import test from 'node:test';
import assert from 'node:assert/strict';
import { Course, HOLES, ROUND_SIZES } from '../public/shared/course.js';
import { CLUBS, clubById } from '../public/shared/clubs.js';
import { simulateShot, dropPoint, clubReach, powerFor, suggestClub } from '../public/shared/physics.js';
import { MODES, TRIES, shotValue, beats, bestOf } from '../public/shared/modes.js';
import { Room } from '../server/room.js';

const courses = HOLES.map((_, i) => new Course(i));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('saha: tee ve bayrak doğru zeminde, greenler oynanabilir eğimde', () => {
  for (const c of courses) {
    assert.equal(c.surfaceAt(0, 0), 'tee');
    assert.equal(c.surfaceAt(c.pin.x, c.pin.z), 'green');
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      assert.ok(c.normalAt(c.pin.x + x, c.pin.z + z)[1] > 0.997, `${c.hole.name} green çok eğimli`);
    }
  }
});

test('sopalar uzundan kısaya sıralı, %50 güç kabaca yarı mesafe', () => {
  const r = CLUBS.filter((c) => !c.putter).map((c) => clubReach(c, 'tee'));
  for (let i = 1; i < r.length; i++) assert.ok(r[i] < r[i - 1]);
  const half = clubReach(clubById('7i'), 'tee', 0.5) / clubReach(clubById('7i'), 'tee');
  assert.ok(half > 0.42 && half < 0.6, `oran ${half}`);
});

test('powerFor önerdiği güçle istenen mesafeyi verir', () => {
  for (const id of ['7i', 'pw', 'sw']) {
    const c = clubById(id), d = clubReach(c, 'fairway') * 0.7;
    assert.ok(Math.abs(clubReach(c, 'fairway', powerFor(c, 'fairway', d)) - d) < 3);
  }
});

test('açık yüz topu sağa, kapalı yüz sola götürür', () => {
  const shot = (face) => simulateShot({ course: courses[0], from: { x: 0, z: 0 }, surface: 'tee', club: clubById('7i'), power: 0.8, aim: 0, face });
  assert.ok(shot(8).end.x > shot(0).end.x + 5);
  assert.ok(shot(-8).end.x < shot(0).end.x - 5);
});

test('düz kısa putt girer, çok sert putt girmez', () => {
  const c = courses[0];
  const from = { x: c.pin.x, z: c.pin.z + 1.5 };
  const putt = (power) => simulateShot({ course: c, from, surface: 'green', club: clubById('pt'), power, aim: 0 });
  assert.equal(putt(0.32).result, 'holed');
  assert.notEqual(putt(1).result, 'holed');
});

test('suya giden top kuru bir yere bırakılır', () => {
  const c = courses[2], from = { x: 0, z: -340 };
  const res = simulateShot({ course: c, from, surface: 'fairway', club: clubById('sw'), power: 0.62, aim: 0.1 });
  assert.equal(res.result, 'water');
  const d = dropPoint(c, res.lastDry, from);
  assert.ok(!['water', 'out'].includes(c.surfaceAt(d.x, d.z)));
});

test('her sopa, güç ve yönde simülasyon sonlu ve geçerli', () => {
  const ok = new Set(['holed', 'water', 'out', 'tee', 'fairway', 'fringe', 'green', 'rough', 'sand']);
  for (const c of courses) for (const club of CLUBS) for (const power of [0.03, 0.5, 1.12]) for (const face of [-20, 0, 20]) {
    const from = club.putter ? { x: c.pin.x + 6, z: c.pin.z } : { x: 0, z: 0 };
    const r = simulateShot({ course: c, from, surface: club.putter ? 'green' : 'tee', club, power, face, aim: 0.2, wind: { x: 5, z: -3 }, seed: 7 });
    assert.ok(ok.has(r.result), r.result);
    assert.ok(r.path.every(Number.isFinite));
    assert.ok(r.duration < 46);
  }
});

test('saha: su her yerde kıyıdan alçakta, göller birbirine karışmaz', () => {
  for (const c of courses) {
    const [x0, x1, z0, z1] = c.hole.bounds;
    for (let x = x0; x <= x1; x += 3) for (let z = z0; z <= z1; z += 3) {
      const d = c.sdWater(x, z);
      if (d > 20) continue;
      const gap = c.heightAt(x, z) - c.waterLevelAt(x, z);
      if (d < -2) assert.ok(gap < 0, `${c.hole.name} (${x},${z}) göl içinde kara: ${gap}`);
      // Su yüzeyi kıyıdan yaklaşık 3 m taşarak çizilir; daha uzaktaki çukurlar kuru görünür.
      if (d > 1 && d < 5) assert.ok(gap > 0, `${c.hole.name} (${x},${z}) kıyı suyun altında: ${gap}`);
      assert.ok(Math.abs(c.heightAt(x + 0.1, z) - c.heightAt(x, z)) < 0.2, `${c.hole.name} (${x},${z}) zeminde basamak var`);
    }
  }
});

// Önerilen sopa, nişan ve gücü kusursuz uygulayan oyuncu.
test('önerilen vuruşlarla her delik cezasız ve makul skorla biter', () => {
  for (const c of courses) {
    let ball = { x: 0, z: 0, surface: 'tee' }, strokes = 0, res;
    do {
      const dist = c.distToPin(ball.x, ball.z), club = suggestClub(ball.surface, dist);
      const climb = c.pin.y - c.heightAt(ball.x, ball.z);
      const power = powerFor(club, ball.surface, Math.max(0.3, dist + (club.putter ? climb * 14 + 0.4 : climb)));
      const aim = c.defaultAim(ball.x, ball.z, clubReach(club, ball.surface));
      res = simulateShot({ course: c, from: ball, surface: ball.surface, club, power, aim, seed: ++strokes });
      assert.ok(res.result !== 'water' && res.result !== 'out', `${c.hole.name} ${strokes}. vuruş: ${res.result}`);
      ball = { ...res.end, surface: res.result };
    } while (res.result !== 'holed' && strokes < 12);
    assert.ok(strokes <= c.hole.par + 1, `${c.hole.name}: ${strokes} vuruş`);
  }
});

test('ada green: adayı aşıp suya düşen top adaya değil tee tarafına bırakılır', () => {
  const c = courses.find((q) => q.hole.island), from = { x: 0, z: 0 };
  const res = simulateShot({ course: c, from, surface: 'tee', club: clubById('7i'), power: 1, aim: 0.03 });
  assert.equal(res.result, 'water');
  assert.ok(res.end.z < c.hole.green.z, 'top adayı aştı');
  const d = dropPoint(c, res.lastDry, from);
  assert.ok(d.z > c.hole.green.z + c.hole.green.rz + 10, `bırakılan yer ${d.z}`);
  assert.ok(!['water', 'out', 'sand'].includes(c.surfaceAt(d.x, d.z)));
});

// --- Oda ---

function phone() {
  const conn = { log: [], sendRaw: (d) => conn.log.push(JSON.parse(d)), send: (m) => conn.log.push(m), replaced: () => { conn.wasReplaced = true; } };
  conn.state = () => conn.log.filter((m) => m.t === 'state').at(-1);
  return conn;
}
const fast = { settle: 0, holeEnd: 60, dropped: 40, idle: 80 };
// Uçuş süresi gerçek zamanlıdır; testte sonuç hemen işlensin diye setTimeout kısaltılır.
function quickRoom() {
  const room = new Room('TEST', { timing: { ...fast, settle: -1e6 }, random: () => 0.1 });
  return room;
}

test('oda: sıra, skor ve delik geçişi', async () => {
  const room = quickRoom();
  const [a, b, v] = [phone(), phone(), phone()];
  room.addViewer(v);
  const A = room.join(a, { name: 'Ayşe' }).player, B = room.join(b, { name: '<b>Can</b>' }).player;
  assert.equal(B.name, 'bCan/b');
  room.start();
  assert.equal(room.turn, A.id);
  assert.equal(room.ctx.club, '7i');

  room.swing(B, { power: 1, face: 0 }); // Sırası değil
  assert.equal(room.phase, 'play');
  room.swing(A, { power: 0.9, face: 0 });
  assert.equal(room.phase, 'flight');
  assert.ok(v.log.at(-2).path.length > 100, 'izleyici yörünge alır');
  assert.equal(a.log.at(-2).path, undefined, 'telefon yörünge almaz');
  await wait(15);
  assert.equal(room.turn, B.id, 'önce herkes tee vuruşunu yapar');

  // Topları çukurun dibine koyup bitir
  for (const p of [B, A]) {
    if (p === B) { room.swing(B, { power: 0.5, face: 0 }); await wait(15); }
    p.ball = { x: room.course.pin.x, z: room.course.pin.z + 1, surface: 'green' };
  }
  for (let i = 0; i < 12 && room.phase === 'play'; i++) {
    const p = room.current;
    p.ball = { x: room.course.pin.x, z: room.course.pin.z + 1, surface: 'green' };
    room.club(p, 'pt');
    room.aim(p, 0);
    room.swing(p, { power: 0.3, face: 0 });
    await wait(15);
  }
  assert.equal(room.phase, 'holeEnd');
  assert.ok(A.scores[0] >= 2 && B.scores[0] >= 2);
  room.next();
  assert.equal(room.holeIndex, 1);
  assert.equal(room.phase, 'play');
  room.destroy();
});

test('oda: kopan oyuncunun sırası geçer, aynı jetonla geri döner', async () => {
  const room = quickRoom();
  const [a, b] = [phone(), phone()];
  const A = room.join(a, { name: 'A' }).player, B = room.join(b, { name: 'B' }).player;
  room.start();
  room.dropPlayer(A, a);
  await wait(60);
  assert.equal(room.turn, B.id);
  const a2 = phone();
  const again = room.join(a2, { name: 'A', token: A.token }).player;
  assert.equal(again, A);
  assert.equal(room.players.length, 2);
  assert.equal(A.away, false);
  room.destroy();
});

test('oda: herkes koparsa oyun bekler, dönen kaldığı yerden oynar', async () => {
  const room = quickRoom();
  const a = phone();
  const A = room.join(a, { name: 'A' }).player;
  room.start();
  room.dropPlayer(A, a);
  await wait(60);
  assert.equal(room.phase, 'play');
  room.join(phone(), { name: 'A', token: A.token });
  assert.equal(room.turn, A.id);
  room.destroy();
});

test('oda: vuruş sınırına ulaşan topu kaldırır, bozuk girdi yok sayılır', async () => {
  const room = quickRoom();
  const A = room.join(phone(), { name: 'A' }).player;
  room.start();
  room.swing(A, { power: NaN });
  room.aim(A, 'x');
  room.club(A, 'yok');
  assert.equal(room.phase, 'play');
  for (let i = 0; i < 8; i++) { room.club(A, 'pt'); room.swing(A, { power: 0.03, face: 0 }); await wait(10); }
  assert.equal(room.phase, 'holeEnd');
  assert.equal(A.scores[0], 8);
  room.destroy();
});

// Deliği herkes için bitirip sıradakine geçer.
function finishHole(room) {
  for (const p of room.players) { p.done = true; p.scores[room.holeIndex] = 4; }
  room.phase = 'holeEnd';
  room.next();
}

test('oda: seçilen sayıda delik oynanır, sonraki kısa oyun kaldığı yerden sürer', () => {
  const room = quickRoom(), a = phone();
  room.join(a, { name: 'A' });
  assert.deepEqual(a.state().upcoming, { mode: 'stroke', size: 3, holes: [0, 1, 2] });
  const played = [];
  const playRound = () => {
    room.start();
    assert.equal(a.state().upcoming, null);
    const holes = [];
    while (room.phase !== 'gameEnd') { holes.push(room.holeIndex); finishHole(room); }
    assert.deepEqual(holes, a.state().round);
    played.push(holes);
  };
  playRound();
  room.setup({ n: 6 });
  playRound();
  playRound();
  room.setup({ n: 9 });
  playRound();
  assert.deepEqual(played, [[0, 1, 2], [3, 4, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6, 7, 8]]);
  room.destroy();
});

test('oda: delik sayısı oyun sürerken ya da geçersiz değerle değişmez', () => {
  const room = quickRoom();
  room.join(phone(), { name: 'A' });
  for (const n of [0, 4, 99, '6', NaN, null]) room.setup({ n });
  assert.equal(room.size, ROUND_SIZES[0]);
  room.start();
  room.setup({ n: 9, mode: 'pin' });
  assert.equal(room.nextMode, 'stroke');
  assert.equal(room.size, ROUND_SIZES[0]);
  assert.equal(room.round.length, ROUND_SIZES[0]);
  room.destroy();
});

test('oda: başa dönen oyunda ilk vuruş sırası oynanan önceki deliğe göre', () => {
  const room = quickRoom();
  const A = room.join(phone(), { name: 'A' }).player, B = room.join(phone(), { name: 'B' }).player;
  room.setup({ n: 6 });
  room.first = 6; // 7, 8, 9, 1, 2, 3
  room.start();
  assert.equal(room.turn, A.id);
  finishHole(room);
  finishHole(room);
  for (const p of [A, B]) p.done = true;
  A.scores[8] = 5; B.scores[8] = 3;
  room.phase = 'holeEnd';
  room.next();
  assert.equal(room.holeIndex, 0);
  assert.equal(room.turn, B.id);
  room.destroy();
});

// --- Yarışmalar ---

test('yarışma: su ve saha dışı sayılmaz, uzun vuruşta büyük, bayrakta küçük değer iyidir', () => {
  assert.equal(shotValue('drive', { result: 'rough', total: 231.44, left: 200 }), 231.4);
  assert.equal(shotValue('pin', { result: 'green', total: 130, left: 2.26 }), 2.3);
  assert.equal(shotValue('pin', { result: 'water', total: 130, left: 2 }), null);
  assert.equal(bestOf('drive', [null, 210, 231.4, 190]), 231.4);
  assert.equal(bestOf('pin', [12, null, 0, 3]), 0);
  assert.equal(bestOf('pin', [null, null]), null);
  assert.equal(beats('pin', 5, 5), false);
  for (const m of Object.values(MODES)) for (const h of m.holes ?? []) assert.ok(HOLES[h]);
});

test('yarışma: herkes 3 hak kullanır, geride olan önce vurur, sonra oyun biter', async () => {
  const room = quickRoom(), [a, b] = [phone(), phone()];
  const A = room.join(a, { name: 'A' }).player, B = room.join(b, { name: 'B' }).player;
  room.setup({ mode: 'pin' });
  assert.deepEqual(a.state().upcoming.holes, [0]);
  room.start();
  assert.equal(room.phase, 'play');
  const order = [];
  // A her seferinde bayrağa yakın, B kısa vurur.
  for (let i = 0; i < 20 && room.phase === 'play'; i++) {
    const p = room.current;
    order.push(p.name);
    assert.deepEqual([p.ball.x, p.ball.z], [0, 0], 'her hak tee vuruşudur');
    room.swing(p, { power: p === A ? room.ctx.mark : 0.4, face: 0 });
    await wait(15);
  }
  assert.equal(order.join(''), 'ABBABA');
  assert.equal(room.phase, 'gameEnd');
  assert.equal(A.tries.length, TRIES);
  assert.ok(bestOf('pin', A.tries) < bestOf('pin', B.tries));
  assert.deepEqual(a.state().players[0].ball, A.mark, 'en iyi vuruşun yeri işaretlenir');
  assert.ok(A.scores.every((s) => s === null), 'yarışma skor kartına yazılmaz');

  room.start();
  assert.equal(room.holeIndex, MODES.pin.holes[1], 'yeni yarışma başka delikte');
  assert.deepEqual(A.tries, []);
  room.destroy();
});

test('yarışma: suya giden hak sayılmaz ama harcanır', async () => {
  const room = quickRoom(), A = room.join(phone(), { name: 'A' }).player;
  room.setup({ mode: 'pin' });
  room.contests.pin = 1; // Ada
  room.start();
  room.swing(A, { power: room.ctx.mark * 0.8, face: 0 });
  await wait(15);
  assert.deepEqual(A.tries, [null]);
  assert.equal(A.mark, null);
  assert.equal(room.turn, A.id);
  assert.equal(A.strokes, 1, 'ceza vuruşu eklenmez');
  room.destroy();
});

test('yarışma: atlanan ve sonradan katılan oyuncu yarışmayı kilitlemez', async () => {
  const room = quickRoom();
  const A = room.join(phone(), { name: 'A' }).player, B = room.join(phone(), { name: 'B' }).player;
  room.setup({ mode: 'drive' });
  room.start();
  assert.equal(room.ctx.club, 'dr');
  room.skip(A);
  assert.equal(room.turn, B.id);
  room.swing(B, { power: 1, face: 0 });
  const C = room.join(phone(), { name: 'C' }).player;
  await wait(15);
  assert.equal(room.turn, C.id, 'yeni gelenin hakkı daha çok');
  room.leave(C);
  for (let i = 0; i < 2; i++) { room.swing(B, { power: 1, face: 0 }); await wait(15); }
  assert.equal(room.phase, 'gameEnd');
  assert.ok(bestOf('drive', B.tries) > 180);
  room.destroy();
});

test('oda: karakter doğrulanır, sonradan değiştirilebilir', () => {
  const room = quickRoom(), a = phone();
  const A = room.join(a, { name: 'A', char: 'robot' }).player;
  assert.equal(a.state().players[0].char, 'robot');
  room.look(A, 'panda');
  assert.equal(a.state().players[0].char, 'panda');
  room.look(A, '../x');
  assert.equal(a.state().players[0].char, 'klasik');
  room.destroy();
});
