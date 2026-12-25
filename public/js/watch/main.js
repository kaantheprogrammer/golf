import { Link } from '../net.js';
import { HOLES } from '../../shared/course.js';
import { clubById } from '../../shared/clubs.js';
import { MODES, TRIES, isContest, shotValue, beats, bestOf } from '../../shared/modes.js';
import { LIE_NAMES, pct, metres, relText, relClass, totalStrokes, tryText, rankKey, ranked, winners, scoreText, scoreClass } from '../text.js';
import { gamePicker } from '../pick.js';
import * as sound from '../sound.js';
import { Stage } from './stage.js';
import { HoleMap } from './map.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const nf = (v, d = 1) => v.toLocaleString('tr-TR', { maximumFractionDigits: d });

let state = null, view = null, showCode = false, live = null, aim = 0, toastTimer = null;
let room = (new URLSearchParams(location.search).get('oda') || '').toUpperCase();

let stage;
try {
  stage = new Stage($('view'), { onShotEnd, onLive: (l) => { live = l; } });
} catch (err) {
  console.error(err);
  banner('Bu tarayıcıda WebGL açılamadı. Chrome ile dene ya da donanım hızlandırmayı aç.');
  throw err;
}
$('softNote').hidden = !stage.soft;
const map = new HoleMap($('map'));

function banner(text, link) {
  $('banner').replaceChildren(text || '');
  if (link) { const a = el('a', '', link.text); a.href = link.href; $('banner').append(' ', a); }
  $('banner').hidden = !text;
}

const link = new Link({
  hello: () => ({ t: 'view', room, hostKey: sessionStorage.getItem(`golf.host.${room}`) }),
  onStatus: (ok) => banner(ok ? '' : 'Sunucu bağlantısı koptu, yeniden bağlanılıyor'),
  onMessage(m) {
    if (m.t === 'viewing') {
      view = m;
      room = m.room;
      if (m.hostKey) sessionStorage.setItem(`golf.host.${room}`, m.hostKey);
      history.replaceState(null, '', `/watch?oda=${room}`);
      $('qr').src = `/qr.svg?oda=${room}`;
      $('code').textContent = room;
      $('playUrl').textContent = `${m.playUrl}/play`;
      // Aynı ağ ve sertifika adımları yalnızca yerel IP ile oynarken gerekir.
      $('wifiStep').hidden = $('certStep').hidden = !/^\d+\.\d+\.\d+\.\d+/.test(m.playUrl);
    } else if (m.t === 'state') {
      state = m;
      if (m.phase !== 'flight') live = null;
      if (m.ctx) aim = m.ctx.aim;
      stage.setState(m);
      map.load(stage.course);
      render();
    } else if (m.t === 'shot') {
      stage.playShot(m);
      $('meter').style.setProperty('--v', `${Math.min(100, m.power * 100)}%`);
    } else if (m.t === 'aim') {
      aim = m.a;
      stage.setAim(m.a);
      paintWind();
    } else if (m.t === 'pose') stage.setPose(m.a, m.w);
    else if (m.t === 'error') { link.close(); banner(m.text, { text: 'Yeni oyun aç', href: '/watch' }); }
  },
});

// --- Arayüz ---

const pickers = ['lobbyPick', 'cardPick'].map((id) => gamePicker($(id), (m) => link.send(m)));
const portrait = (p) => { const i = el('img', 'face'); i.src = `/img/${p.char}.webp`; i.alt = ''; return i; };

const current = () => state.players.find((p) => p.id === state.turn);

function paintWind() {
  $('windArrow').style.rotate = `${((Math.atan2(state.wind.x, -state.wind.z) - aim) * 180) / Math.PI}deg`;
}

function render() {
  const { phase } = state, playing = phase === 'play' || phase === 'flight', hole = HOLES[state.hole];
  document.body.classList.toggle('playing', phase !== 'lobby');
  $('hud').hidden = !playing;
  $('lobby').hidden = phase !== 'lobby' && !showCode;
  $('btnCode').hidden = phase === 'lobby';
  $('btnCode').textContent = showCode ? 'Kodu gizle' : `Kod ${state.room}`;
  $('btnSkip').hidden = phase !== 'play' || !view?.hostKey || state.players.length < 2;
  for (const paint of pickers) paint(view?.hostKey ? state.upcoming : null);
  renderCard();

  if (phase === 'lobby') {
    const rows = state.players.map((p) => { const li = el('li'); li.style.setProperty('--c', p.color); li.append(portrait(p), el('span', '', p.name)); return li; });
    if (!rows.length) rows.push(el('li', 'empty', 'Henüz kimse katılmadı'));
    $('players').replaceChildren(...rows);
    $('start').disabled = !state.players.some((p) => p.on);
    $('start').hidden = !view?.hostKey;
    return;
  }
  if (!playing) return;

  $('holeNo').textContent = state.hole + 1;
  const contest = isContest(state.mode);
  $('holeName').textContent = contest ? MODES[state.mode].name : hole.name;
  $('holePar').textContent = contest ? hole.name : `Par ${hole.par}`;
  $('wind').textContent = `${nf(state.wind.speed)} m/s`;
  paintWind();

  const cur = current();
  $('board').tBodies[0].replaceChildren(...ranked(state).map((p) => {
    const tr = el('tr', `${p.id === state.turn ? 'on' : ''} ${p.on && !p.away ? '' : 'off'}`), name = el('td');
    tr.style.setProperty('--c', p.color);
    name.append(el('i'), p.name);
    tr.append(name, el('td', `num rel ${scoreClass(state, p)}`, scoreText(state, p)), el('td', 'num', contest ? `${p.tries.length}/${TRIES}` : p.done ? 'Bitti' : p.strokes || '–'));
    return tr;
  }));

  $('now').hidden = !cur;
  if (!cur) return;
  $('now').style.setProperty('--c', cur.color);
  if ($('nowFace').dataset.char !== cur.char) { $('nowFace').dataset.char = cur.char; $('nowFace').src = `/img/${cur.char}.webp`; }
  $('nowName').textContent = cur.name;
  $('nowStroke').textContent = `${cur.strokes + (phase === 'play' ? 1 : 0)}. ${contest ? 'hak' : 'vuruş'}`;
  if (phase === 'play' && state.ctx) {
    const c = state.ctx;
    const lead = state.mode === 'drive' ? winners(state)[0] : null;
    if (state.mode === 'drive') setInfo('Geçilecek', lead ? scoreText(state, lead) : '–', 'Lider', lead?.name || '–', 'Sopa', clubById(c.club).name);
    else setInfo('Bayrağa', metres(c.dist), 'Zemin', LIE_NAMES[c.lie], 'Sopa', clubById(c.club).name);
    $('meter').style.setProperty('--v', '0%');
    $('meter').style.setProperty('--m', `${c.mark * 100}%`);
  }
}

function setInfo(...v) { ['l1', 'v1', 'l2', 'v2', 'l3', 'v3'].forEach((id, i) => { if ($(id).textContent !== v[i]) $(id).textContent = v[i]; }); }

function toast(big, small, ms = 3000) {
  const [b, s] = $('toast').children;
  b.textContent = big;
  s.textContent = small;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}

function onShotEnd(s) {
  const p = state.players.find((q) => q.id === s.player), name = p?.name || '', par = HOLES[state.hole].par;
  if (isContest(state.mode)) return contestToast(s, name);
  if (s.result === 'holed') toast(s.strokes === 1 ? 'Hole in one!' : relText(s.strokes - par, true), `${name}, ${s.strokes} vuruş`);
  else if (s.result === 'water') toast('Suya düştü', '1 ceza vuruşu');
  else if (s.result === 'out') toast('Saha dışı', '1 ceza vuruşu');
  else if (s.club === 'pt') toast(`${metres(s.left)} kaldı`, name);
  else toast(metres(s.total), `${LIE_NAMES[s.result]}, bayrağa ${metres(s.left)}`);
}

function contestToast(s, name) {
  const { mode, players } = state, v = shotValue(mode, s);
  if (v === null) return toast(s.result === 'water' ? 'Suya düştü' : 'Saha dışı', `${name}, bu hak sayılmadı`);
  const lead = bestOf(mode, players.map((p) => bestOf(mode, p.tries)));
  toast(s.result === 'holed' ? 'Hole in one!' : tryText(v), beats(mode, v, lead) ? `${name} öne geçti` : mode === 'pin' ? `${name}, bayrağa uzaklık` : name);
}

function renderCard() {
  const show = state.phase === 'holeEnd' || state.phase === 'gameEnd', end = state.phase === 'gameEnd';
  $('scorecard').hidden = !show;
  if (!show) return;
  const [head, body] = [$('scorecard').querySelector('thead'), $('scorecard').querySelector('tbody')];
  const list = ranked(state), won = winners(state), contest = isContest(state.mode);
  $('cardTitle').textContent = !end ? `${state.hole + 1}. delik tamamlandı`
    : list.length < 2 ? 'Oyun bitti' : !won.length ? 'Sayılan vuruş yok'
      : won.length > 1 ? `${won.map((p) => p.name).join(' ve ')} berabere` : `${won[0].name} kazandı`;
  const tr = el('tr');
  if (contest) tr.append(el('th', '', 'Oyuncu'), ...Array.from({ length: TRIES }, (_, i) => el('th', '', `${i + 1}. hak`)), el('th', '', 'En iyi'));
  else tr.append(el('th', '', 'Oyuncu'), ...state.round.map((i) => {
    const th = el('th', i === state.hole && !end ? 'on' : '', i + 1);
    th.append(el('small', '', `Par ${HOLES[i].par}`));
    return th;
  }), el('th', 'sum', 'Vuruş'), el('th', '', 'Skor'));
  head.replaceChildren(tr);
  body.replaceChildren(...list.map((p) => {
    const r = el('tr'), n = el('td'), rel = rankKey(state, p);
    r.style.setProperty('--c', p.color);
    n.append(el('i'), p.name);
    if (contest) {
      const best = bestOf(state.mode, p.tries);
      r.append(n, ...Array.from({ length: TRIES }, (_, i) => el('td', p.tries[i] === best && best !== null ? 'best' : '', p.tries[i] === null ? 'Sayılmadı' : tryText(p.tries[i] ?? null))), el('td', '', tryText(best)));
      return r;
    }
    r.append(n, ...state.round.map((i) => {
      const td = el('td'), s = p.scores[i];
      td.append(s === null ? '–' : el('span', `sc ${relClass(s - HOLES[i].par)}`, s));
      return td;
    }), el('td', 'sum', totalStrokes(p.scores) || '–'), el('td', `rel ${relClass(rel)}`, relText(rel)));
    return r;
  }));
  $('cardNext').textContent = end ? 'Yeniden oyna' : state.hole !== state.round.at(-1) ? 'Sıradaki delik' : 'Sonuçları göster';
  $('cardNext').hidden = !view?.hostKey;
}

// Harita ve uçuş göstergesi en çok saniyede 12 kez, yalnızca değişince yenilenir.
let mapKey = '';
setInterval(() => {
  if (!state || $('hud').hidden) return;
  const c = state.phase === 'play' ? state.ctx : null, cur = current();
  if (live && cur) setInfo('Mesafe', metres(live.dist), 'Yükseklik', `${nf(live.height, 0)} m`, 'Sopa', stage.shot ? `${clubById(stage.shot.club).short} ${pct(stage.shot.power)}` : '');
  const balls = [];
  for (const p of state.players) {
    if ((p.done && !isContest(state.mode)) || !p.ball || (p.strokes === 0 && p !== cur)) continue;
    balls.push(live && p === cur ? { x: live.pos.x, z: live.pos.z, color: p.color } : { ...p.ball, color: p.color });
  }
  const view = { balls, aim: c && cur ? { x: cur.ball.x, z: cur.ball.z, a: aim, reach: Math.min(c.reach, c.dist) } : null };
  const key = `${state.hole}${JSON.stringify(view)}`;
  if (key !== mapKey) { mapKey = key; map.draw(view); }
}, 80);

$('start').onclick = () => { sound.unlock(); link.send({ t: 'start' }); };
$('cardNext').onclick = () => link.send({ t: state.phase === 'gameEnd' ? 'start' : 'next' });
$('btnSkip').onclick = () => link.send({ t: 'skip' });
$('btnCode').onclick = () => { showCode = !showCode; render(); };
$('btnSound').onclick = () => sound.unlock();
$('btnFull').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
// Tarayıcılar sesi ancak bir dokunuştan sonra açar.
addEventListener('pointerdown', () => { sound.unlock(); $('btnSound').hidden = true; }, { once: true });
navigator.wakeLock?.request('screen').catch(() => {});
