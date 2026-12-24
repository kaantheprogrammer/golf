// Bir oyun odası: oyuncular, sıra, vuruş ve skor. Tek doğru kaynak burasıdır;
// telefon yalnızca niyet (nişan, sopa, vuruş) gönderir.
import { randomBytes } from 'node:crypto';
import { Course, HOLES, ROUND_SIZES } from '../public/shared/course.js';
import { CLUBS, MAX_POWER, clubById } from '../public/shared/clubs.js';
import { MODES, TRIES, isContest, shotValue, beats, bestOf } from '../public/shared/modes.js';
import { characterId } from '../public/shared/characters.js';
import { simulateShot, dropPoint, clubReach, powerFor, suggestClub } from '../public/shared/physics.js';

export const MAX_PLAYERS = 8;
const COLORS = ['#e5484d', '#2f7de1', '#f5b800', '#8e5bd9', '#f0762b', '#12a594', '#e25aa0', '#4a5560'];
const courses = [];
const courseAt = (i) => (courses[i] ??= new Course(i));

const DEFAULT_TIMING = { settle: 2600, holeEnd: 14000, dropped: 12000, idle: 90000 };
const num = (v, lo, hi, fallback = 0) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);

export class Room {
  constructor(code, { timing = {}, random = Math.random } = {}) {
    this.code = code;
    this.hostKey = randomBytes(9).toString('base64url');
    this.timing = { ...DEFAULT_TIMING, ...timing };
    this.random = random;
    this.players = [];
    this.viewers = new Set();
    this.phase = 'lobby'; // lobby | play | flight | holeEnd | gameEnd
    this.holeIndex = 0;
    this.mode = 'stroke'; // Oynanan (ya da biten) oyunun türü
    this.nextMode = 'stroke';
    this.contests = {}; // Tür başına oynanan yarışma sayısı; delik buna göre değişir
    this.size = ROUND_SIZES[0]; // Sıradaki oyunun delik sayısı
    this.first = 0; // Sıradaki oyunun ilk deliği
    this.round = []; // Oynanan (ya da biten) oyunun delikleri, sırayla
    this.wind = { x: 0, z: 0, speed: 0 };
    this.turn = null;
    this.ctx = null;
    this.armed = false;
    this.shot = null;
    this.timer = null;
    this.turnTimer = null;
    this.nextId = 1;
    this.touched = Date.now();
  }

  get course() { return courseAt(this.holeIndex); }
  get current() { return this.players.find((p) => p.id === this.turn) || null; }
  get empty() { return !this.viewers.size && !this.players.some((p) => p.conn); }

  // --- Bağlantılar ---

  addViewer(conn) {
    this.viewers.add(conn);
    this.broadcast();
    if (this.phase === 'flight') conn.send({ ...this.shot, elapsed: (Date.now() - this.shotAt) / 1000 });
  }

  removeViewer(conn) {
    if (this.viewers.delete(conn)) this.broadcast();
  }

  join(conn, { name, token, hand, char }) {
    let p = token && this.players.find((q) => q.token === token);
    if (p) {
      if (p.conn && p.conn !== conn) p.conn.replaced();
    } else {
      if (this.players.length >= MAX_PLAYERS) {
        // Yer açmak için kopmuş oyunculardan en eskisi çıkarılır.
        const gone = this.players.find((q) => !q.conn && q.id !== this.turn);
        if (!gone) return { error: 'Oda dolu. En fazla 8 oyuncu katılabilir.' };
        this.players.splice(this.players.indexOf(gone), 1);
      }
      const used = new Set(this.players.map((q) => q.color));
      p = {
        id: this.nextId++, token: randomBytes(12).toString('base64url'),
        color: COLORS.find((c) => !used.has(c)) || COLORS[0],
        scores: HOLES.map(() => null), tries: [], strokes: 0, done: false, away: false, ball: null, mark: null,
      };
      this.players.push(p);
      if (this.phase !== 'lobby') this.#tee(p);
      if (this.phase === 'holeEnd' || this.phase === 'gameEnd') p.done = true;
    }
    p.name = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || p.name || `Oyuncu ${p.id}`;
    p.hand = hand === 'left' ? 'left' : 'right';
    p.char = characterId(char);
    p.conn = conn;
    p.away = false;
    if (this.phase === 'play') {
      if (!this.current) this.#nextTurn();
      else if (this.turn === p.id) this.#watchTurn();
    }
    this.broadcast();
    return { player: p };
  }

  look(p, char) {
    p.char = characterId(char);
    this.broadcast();
  }

  dropPlayer(p, conn) {
    if (p.conn !== conn) return; // Oyuncu başka bir sekmeden yeniden bağlanmış.
    p.conn = null;
    if (this.phase === 'lobby') this.#removeLater(p);
    else if (this.turn === p.id && this.phase === 'play') { this.armed = false; this.#watchTurn(); }
    this.broadcast();
  }

  leave(p) {
    p.conn = null;
    this.players = this.players.filter((q) => q !== p);
    if (this.phase === 'play' && this.turn === p.id) this.#nextTurn();
    this.broadcast();
  }

  #removeLater(p) {
    setTimeout(() => {
      if (!p.conn && this.phase === 'lobby' && this.players.includes(p)) this.leave(p);
    }, this.timing.dropped).unref?.();
  }

  // --- Oyun akışı ---

  get waiting() { return this.phase === 'lobby' || this.phase === 'gameEnd'; }
  get contest() { return isContest(this.mode); }

  setup({ mode, n }) {
    if (!this.waiting) return;
    if (typeof mode === 'string' && Object.hasOwn(MODES, mode)) this.nextMode = mode;
    if (ROUND_SIZES.includes(n)) this.size = n;
    this.broadcast();
  }

  // Kısa oyunlar kalınan yerden sürer, böylece art arda oynayanlar bütün sahayı görür.
  #upcoming() {
    const { holes } = MODES[this.nextMode];
    if (holes) return [holes[(this.contests[this.nextMode] ?? 0) % holes.length]];
    const from = this.size === HOLES.length ? 0 : this.first;
    return Array.from({ length: this.size }, (_, i) => (from + i) % HOLES.length);
  }

  start() {
    if (!this.waiting) return;
    this.players = this.players.filter((p) => p.conn);
    if (!this.players.length) return;
    for (const p of this.players) { p.scores = HOLES.map(() => null); p.away = false; }
    this.round = this.#upcoming();
    this.mode = this.nextMode;
    if (this.contest) this.contests[this.mode] = (this.contests[this.mode] ?? 0) + 1;
    else this.first = (this.round.at(-1) + 1) % HOLES.length;
    this.#startHole(this.round[0]);
  }

  next() {
    if (this.phase !== 'holeEnd') return;
    const next = this.round[this.round.indexOf(this.holeIndex) + 1];
    if (next !== undefined) this.#startHole(next);
    else {
      this.phase = 'gameEnd';
      clearTimeout(this.timer);
      this.broadcast();
    }
  }

  #startHole(i) {
    clearTimeout(this.timer);
    this.holeIndex = i;
    const speed = Math.round(this.random() * 60) / 10, dir = this.random() * Math.PI * 2;
    this.wind = { x: Math.sin(dir) * speed, z: -Math.cos(dir) * speed, speed };
    for (const p of this.players) this.#tee(p);
    this.phase = 'play';
    this.#nextTurn();
    this.broadcast();
  }

  #tee(p) {
    p.strokes = 0;
    p.done = false;
    p.ball = { x: 0, z: 0, surface: 'tee' };
    p.tries = [];
    p.mark = null; // Yarışmada en iyi vuruşun durduğu yer
  }

  #distance(p) { return this.course.distToPin(p.ball.x, p.ball.z); }

  #nextTurn() {
    clearTimeout(this.turnTimer);
    this.armed = false;
    this.ctx = null;
    const here = this.players.filter((p) => p.conn && !p.away);
    const open = here.filter((p) => !p.done);
    if (!open.length) {
      this.turn = null;
      // Kimse bağlı değilse bekle; herkes bitirdiyse deliği kapat.
      if (here.length) this.#endHole();
      return;
    }
    const p = this.contest ? this.#nextInContest(open) : this.#nextInHole(open);
    this.turn = p.id;
    this.#prepare(p, suggestClub(p.ball.surface, this.#distance(p)));
    this.#watchTurn();
  }

  #nextInHole(open) {
    // Önce tee vuruşları (önceki delikte iyi olan önce), sonra çukura en uzak olan.
    const prev = this.round[this.round.indexOf(this.holeIndex) - 1];
    const honor = (p) => p.scores[prev] ?? 99;
    const onTee = open.filter((p) => p.strokes === 0).sort((a, b) => honor(a) - honor(b) || a.id - b.id);
    return onTee[0] || open.sort((a, b) => this.#distance(b) - this.#distance(a))[0];
  }

  // Hakkı çok kalan önce; eşitse geride olan önce vurur, lider sona kalır.
  #nextInContest(open) {
    const best = (p) => bestOf(this.mode, p.tries);
    return open.sort((a, b) => a.tries.length - b.tries.length
      || beats(this.mode, best(a), best(b)) - beats(this.mode, best(b), best(a)) || a.id - b.id)[0];
  }

  #prepare(p, club, keepAim = false) {
    const { x, z, surface } = p.ball;
    const dist = this.#distance(p);
    const reach = clubReach(club, surface);
    const aim = keepAim ? this.ctx.aim : this.course.defaultAim(x, z, reach);
    this.ctx = {
      club: club.id, aim, dist, lie: surface, reach,
      // Yokuş yukarı/aşağı farkı mesafeye kabaca eklenir.
      mark: powerFor(club, surface, Math.max(0.3, dist + this.#climb(p, club) + (club.putter ? 0.4 : 0))),
      climb: this.course.pin.y - this.course.heightAt(x, z),
    };
  }

  #climb(p, club) {
    const dh = this.course.pin.y - this.course.heightAt(p.ball.x, p.ball.z);
    return club.putter ? dh * 14 : dh;
  }

  // Sırası gelen oyuncu koptuysa ya da uzun süre hareketsizse sıra ilerler.
  #watchTurn() {
    clearTimeout(this.turnTimer);
    const p = this.current;
    if (!p) return;
    const others = () => this.players.some((q) => q !== p && q.conn && !q.away && !q.done);
    this.turnTimer = setTimeout(() => {
      if (this.phase !== 'play' || this.turn !== p.id) return;
      if (!p.conn || others()) this.skip(p);
      else this.#watchTurn();
    }, p.conn ? this.timing.idle : this.timing.dropped);
    this.turnTimer.unref?.();
  }

  skip(p = this.current) {
    if (!p || this.phase !== 'play') return;
    p.away = true;
    if (this.turn === p.id) this.#nextTurn();
    this.broadcast();
  }

  back(p) {
    p.away = false;
    if (this.phase === 'play' && !this.current) this.#nextTurn();
    this.broadcast();
  }

  // --- Sırası gelen oyuncunun komutları ---

  #isTurn(p) { return this.phase === 'play' && this.turn === p.id; }

  aim(p, a) {
    if (!this.#isTurn(p) || !Number.isFinite(a)) return;
    this.ctx.aim = Math.atan2(Math.sin(a), Math.cos(a));
    this.#watchTurn();
    this.toViewers({ t: 'aim', a: this.ctx.aim });
  }

  club(p, id) {
    const club = clubById(id);
    if (!this.#isTurn(p) || !club || this.armed) return;
    this.#prepare(p, club, true);
    this.#watchTurn();
    this.broadcast();
  }

  arm(p, on) {
    if (!this.#isTurn(p) || this.armed === !!on) return;
    this.armed = !!on;
    this.#watchTurn();
    this.broadcast();
  }

  pose(p, a, w) {
    if (!this.#isTurn(p) || !Number.isFinite(a)) return;
    this.toViewers({ t: 'pose', a: num(a, -360, 360), w: num(w, -90, 90) });
  }

  swing(p, { power, face }) {
    if (!this.#isTurn(p) || !Number.isFinite(power)) return;
    clearTimeout(this.turnTimer);
    const club = clubById(this.ctx.club);
    power = num(power, 0.03, MAX_POWER);
    face = num(face, -20, 20);
    const from = { x: p.ball.x, z: p.ball.z }, surface = p.ball.surface;
    const res = simulateShot({
      course: this.course, from, surface, club, power, face, aim: this.ctx.aim,
      wind: this.wind, seed: Math.floor(this.random() * 2 ** 31),
    });
    p.strokes++;
    this.phase = 'flight';
    this.armed = false;
    this.shotAt = Date.now();
    this.shot = {
      t: 'shot', player: p.id, club: club.id, power, face, aim: this.ctx.aim,
      path: res.path, step: res.step, duration: res.duration, events: res.events,
      result: res.result, carry: res.carry, total: res.total, apex: res.apex,
      left: res.result === 'holed' ? 0 : this.course.distToPin(res.end.x, res.end.z),
      strokes: p.strokes,
    };
    this.toAll(this.shot);
    this.broadcast();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.#land(p, res, from), res.duration * 1000 + this.timing.settle);
  }

  #land(p, res, from) {
    if (this.contest) this.#landTry(p, res); else this.#landStroke(p, res, from);
    this.phase = 'play';
    this.shot = null;
    this.#nextTurn();
    this.broadcast();
  }

  #landTry(p, res) {
    const holed = res.result === 'holed', { x, z } = holed ? this.course.pin : res.end;
    const v = shotValue(this.mode, { ...res, left: holed ? 0 : this.course.distToPin(x, z) });
    if (beats(this.mode, v, bestOf(this.mode, p.tries))) p.mark = { x, z, surface: res.result };
    p.tries.push(v);
    p.done = p.tries.length >= TRIES;
  }

  #landStroke(p, res, from) {
    const limit = this.course.hole.par + 5;
    if (res.result === 'holed') {
      p.done = true;
      p.ball = { x: this.course.pin.x, z: this.course.pin.z, surface: 'green' };
    } else if (res.result === 'water') {
      p.strokes++;
      const d = dropPoint(this.course, res.lastDry, from);
      p.ball = { ...d, surface: this.course.surfaceAt(d.x, d.z) };
    } else if (res.result === 'out') {
      p.strokes++; // Ceza; top eski yerinden tekrar vurulur.
    } else {
      p.ball = { x: res.end.x, z: res.end.z, surface: res.result };
    }
    if (!p.done && p.strokes >= limit) { p.done = true; p.strokes = limit; }
    if (p.done) p.scores[this.holeIndex] = p.strokes;
  }

  #endHole() {
    clearTimeout(this.timer);
    this.phase = this.contest ? 'gameEnd' : 'holeEnd';
    if (this.contest) return;
    this.timer = setTimeout(() => this.next(), this.timing.holeEnd);
    this.timer.unref?.();
  }

  // --- Yayın ---

  snapshot() {
    return {
      t: 'state', room: this.code, phase: this.phase, hole: this.holeIndex, wind: this.wind,
      turn: this.turn, ctx: this.ctx, armed: this.armed, viewers: this.viewers.size,
      mode: this.mode, round: this.round,
      upcoming: this.waiting ? { mode: this.nextMode, size: this.size, holes: this.#upcoming() } : null,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, color: p.color, hand: p.hand, char: p.char, on: !!p.conn, away: p.away,
        strokes: p.strokes, scores: p.scores, tries: p.tries, done: p.done,
        // Yarışmada bekleyenlerin en iyi vuruşu sahada işaret olarak durur.
        ball: this.contest && p.id !== this.turn ? p.mark : p.ball,
      })),
    };
  }

  broadcast() { this.toAll(this.snapshot()); }

  toViewers(msg) {
    this.touched = Date.now();
    const data = JSON.stringify(msg);
    for (const v of this.viewers) v.sendRaw(data);
  }

  toAll(msg) {
    this.touched = Date.now();
    const data = JSON.stringify(msg);
    for (const v of this.viewers) v.sendRaw(data);
    // Telefonun yörüngeye ihtiyacı yok; yalnızca sonucu gösterir.
    const slim = msg.path ? JSON.stringify({ ...msg, path: undefined, events: undefined }) : data;
    for (const p of this.players) p.conn?.sendRaw(slim);
  }

  destroy() {
    clearTimeout(this.timer);
    clearTimeout(this.turnTimer);
  }
}

export const clubIds = CLUBS.map((c) => c.id);
