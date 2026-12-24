import { Link } from '../net.js';
import { HOLES } from '../../shared/course.js';
import { CLUBS, clubById } from '../../shared/clubs.js';
import { LIE_NAMES, pct, metres, relText, totalRel, relClass } from '../text.js';
import { roundPicker } from '../round.js';
import * as sound from '../sound.js';
import { SwingDetector, AxisGuard, LEVELS, toShot } from './swing.js';

const $ = (id) => document.getElementById(id);
const RAD = Math.PI / 180;
const wrapDeg = (d) => d - 360 * Math.round(d / 360);
const store = {
  get: (k) => { try { return localStorage.getItem(`golf.${k}`); } catch { return null; } },
  set: (k, v) => { try { if (v === null) localStorage.removeItem(`golf.${k}`); else localStorage.setItem(`golf.${k}`, v); } catch { /* gizli sekme */ } },
};
const buzz = (p) => navigator.vibrate?.(p);

let link = null, me = null, state = null;
let level = store.get('level') || 'normal';
let mode = store.get('mode') || 'motion';
let flight = null; // Uçan kendi topum
let aim = 0, dragging = false;

// --- Sensör ---

const iOS = /iP(hone|ad|od)/.test(navigator.userAgent);
const sensor = { ok: false, last: null, guard: new AxisGuard() };

function onMotion(e) {
  const r = e.rotationRate, a = e.accelerationIncludingGravity;
  if (!r || r.alpha === null || !Number.isFinite(r.alpha) || !a || a.x === null) return;
  sensor.ok = true;
  const t = e.timeStamp || performance.now();
  const dt = sensor.last === null ? 0 : Math.min(0.05, Math.max(0, (t - sensor.last) / 1000));
  sensor.last = t;
  const k = iOS ? -1 : 1; // iOS ivmeyi ters işaretle verir
  const up = [a.x * k, a.y * k, a.z * k];
  detector.sample(t, sensor.guard.map([r.alpha * RAD, r.beta * RAD, r.gamma * RAD], up, dt), up);
}

async function startSensor() {
  if (!window.isSecureContext || typeof DeviceMotionEvent === 'undefined') return false;
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    try { if (await DeviceMotionEvent.requestPermission() !== 'granted') return false; } catch { return false; }
  }
  window.addEventListener('devicemotion', onMotion);
  for (let i = 0; i < 15 && !sensor.ok; i++) await new Promise((r) => setTimeout(r, 100));
  return sensor.ok;
}

// --- Vuruş ekranı ---

const swing = { open: false, practice: false, putter: false, touch: false };
let lastPose = 0;

const detector = new SwingDetector({
  onPhase(phase) {
    if (!swing.open || phase === 'idle') return;
    if (phase === 'ready' && $('swing').dataset.phase === 'settle') { buzz(45); sound.play('tick'); }
    paintSwing(phase);
  },
  onPose(theta, twist) { sendPose(theta, twist); },
  onImpact(hit) { impact(toShot(hit, level, swing.putter)); },
});

function sendPose(theta, twist) {
  const now = performance.now();
  if (swing.practice || !swing.open || now - lastPose < 32) return;
  lastPose = now;
  link.send({ t: 'pose', a: Math.round(theta * 10) / 10, w: Math.round(twist) });
}

function openSwing(practice) {
  sound.unlock();
  keepAwake();
  const ctx = state?.ctx;
  Object.assign(swing, { open: true, practice, putter: !practice || myTurn() ? ctx?.club === 'pt' : false, touch: mode === 'touch' || !sensor.ok });
  $('swing').hidden = false;
  $('swing').classList.toggle('touch', swing.touch);
  $('pad').hidden = !swing.touch;
  $('swingBar').hidden = true;
  $('swingFoot').hidden = true;
  $('cancel').hidden = false;
  setPull(0, 0);
  if (!practice) link.send({ t: 'arm', on: true });
  if (swing.touch) paintSwing('ready');
  else { paintSwing('settle'); detector.arm({ putter: swing.putter }); }
}

function closeSwing({ tell = true } = {}) {
  if (!swing.open) return;
  swing.open = false;
  detector.disarm();
  $('swing').hidden = true;
  if (tell && !swing.practice) link.send({ t: 'arm', on: false });
}

function paintSwing(phase) {
  $('swing').dataset.phase = phase;
  if (phase === 'done') return;
  if (swing.touch) {
    $('swingBig').textContent = 'Çek, fırlat';
    $('swingSmall').textContent = 'Aşağı çekerek gücü ayarla, sonra parmağını hızla yukarı it.';
  } else if (phase === 'settle') {
    $('swingBig').textContent = 'Sabit dur';
    $('swingSmall').textContent = 'Telefonu sopa gibi kavra, üst kenarı yere baksın.';
  } else {
    $('swingBig').textContent = 'Vur!';
    $('swingSmall').textContent = swing.putter ? 'Kısa ve yumuşak bir salınım yeter.' : 'Geriye aç, sonra topa vurur gibi salla.';
  }
}

function impact({ power, face }) {
  if (!swing.open) return;
  buzz(swing.putter ? 40 : [30, 20, 90]);
  sound.play('hit', power, swing.putter);
  paintSwing('done');
  $('pad').hidden = true;
  $('swingBig').textContent = pct(power);
  $('swingSmall').textContent = faceText(face);
  $('gotFill').parentElement.style.setProperty('--v', `${Math.min(100, power * 100)}%`);
  const mark = myTurn() ? state.ctx.mark : null;
  $('gotPin').hidden = mark === null;
  if (mark !== null) $('gotPin').parentElement.style.setProperty('--m', `${mark * 100}%`);
  $('swingBar').hidden = false;
  $('cancel').hidden = true;
  if (swing.practice) { $('swingFoot').hidden = false; return; }
  link.send({ t: 'swing', power, face });
  swing.sent = setTimeout(() => closeSwing({ tell: false }), 2200);
}

function faceText(face) {
  const a = Math.abs(face);
  if (a < 0.6) return 'Dümdüz';
  return `${a < 3 ? 'Hafif' : a < 7 ? 'Belirgin' : 'Çok'} ${face > 0 ? 'sağa' : 'sola'}`;
}

// Kavrarken yanlışlıkla iptal olmasın diye basılı tutmak gerekir.
let holdTimer = null;
$('cancel').addEventListener('pointerdown', () => { $('cancel').classList.add('hold'); holdTimer = setTimeout(closeSwing, 700); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
  $('cancel').addEventListener(ev, () => { clearTimeout(holdTimer); $('cancel').classList.remove('hold'); });
}
$('cancel').addEventListener('contextmenu', (e) => e.preventDefault());
$('cancel').addEventListener('keydown', (e) => { if (e.key === 'Enter') closeSwing(); });
$('practiceClose').onclick = () => closeSwing();
$('practiceAgain').onclick = () => openSwing(true);
document.querySelectorAll('[data-practice]').forEach((b) => { b.onclick = () => openSwing(true); });
$('arm').onclick = () => openSwing(false);

// Parmakla vuruş: aşağı çekme miktarı güç, yukarı fırlatma yönü yüz açısı.
const pull = { on: false, max: 0, trail: [] };
function setPull(h, a) { $('padPull').style.setProperty('--h', `${h}px`); $('padPull').style.setProperty('--a', `${a}deg`); }
$('pad').addEventListener('pointerdown', (e) => {
  $('pad').setPointerCapture(e.pointerId);
  Object.assign(pull, { on: true, y: e.clientY, max: 0, trail: [[e.timeStamp, e.clientX, e.clientY]] });
});
$('pad').addEventListener('pointermove', (e) => {
  if (!pull.on) return;
  pull.trail.push([e.timeStamp, e.clientX, e.clientY]);
  while (pull.trail.length > 2 && e.timeStamp - pull.trail[0][0] > 90) pull.trail.shift();
  const full = $('pad').clientHeight * 0.72, d = e.clientY - pull.y;
  const [t0, x0, y0] = pull.trail[0];
  const up = (y0 - e.clientY) / Math.max(1, e.timeStamp - t0); // px/ms
  if (pull.max > 0.04 && up > 0.5) {
    pull.on = false;
    const face = Math.max(-10, Math.min(10, Math.atan2(e.clientX - x0, y0 - e.clientY) / RAD * (swing.putter ? 0.12 : 0.25)));
    impact({ power: pull.max, face: Math.abs(face) < 0.6 ? 0 : face });
    return;
  }
  if (up <= 0.05) pull.max = Math.max(0, Math.min(1.1, d / full));
  setPull(Math.max(0, d), 0);
  $('swingBig').textContent = d > 6 ? pct(pull.max) : 'Çek, fırlat';
  sendPose(pull.max * (swing.putter ? 40 : 170), 0);
});
for (const ev of ['pointerup', 'pointercancel']) {
  $('pad').addEventListener(ev, () => { if (pull.on) { pull.on = false; setPull(0, 0); paintSwing('ready'); sendPose(0, 0); } });
}

// --- Nişan ve sopa ---

const TICK = 16; // şerit üzerinde 1 bölme
const aimScale = () => (state?.ctx?.club === 'pt' ? 0.05 : 0.12); // derece / px
let aimSent = 0, aimTimer = null;

function pinAngle() {
  const p = player();
  const [x, z] = HOLES[state.hole].pin;
  return Math.atan2(x - p.ball.x, -(z - p.ball.z));
}
function paintAim() {
  const off = wrapDeg((aim - pinAngle()) / RAD);
  $('tape').style.setProperty('--x', `${($('aim').clientWidth / 2 - off / aimScale()) % (TICK * 5)}px`);
  const a = Math.abs(off);
  $('aimText').textContent = a < 0.15 ? 'Tam bayrağa' : `Bayrağın ${a.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}° ${off > 0 ? 'sağı' : 'solu'}`;
  $('aim').setAttribute('aria-valuenow', off.toFixed(1));
  $('aim').setAttribute('aria-valuetext', $('aimText').textContent);
  const w = Math.atan2(state.wind.x, -state.wind.z) - aim;
  $('windArrow').style.rotate = `${w / RAD}deg`;
}
function turnAim(deg) {
  aim += deg * RAD;
  paintAim();
  clearTimeout(aimTimer);
  const wait = 50 - (performance.now() - aimSent);
  const go = () => { aimSent = performance.now(); link.send({ t: 'aim', a: aim }); };
  if (wait <= 0) go(); else aimTimer = setTimeout(go, wait);
}
let dragX = 0;
$('aim').addEventListener('pointerdown', (e) => { $('aim').setPointerCapture(e.pointerId); dragging = true; dragX = e.clientX; });
$('aim').addEventListener('pointermove', (e) => {
  if (!dragging) return;
  turnAim(-(e.clientX - dragX) * aimScale());
  dragX = e.clientX;
});
for (const ev of ['pointerup', 'pointercancel']) $('aim').addEventListener(ev, () => { dragging = false; });
$('aim').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') turnAim(-0.5);
  if (e.key === 'ArrowRight') turnAim(0.5);
});
function stepClub(d) {
  const i = CLUBS.findIndex((c) => c.id === state.ctx.club) + d;
  if (CLUBS[i]) link.send({ t: 'club', id: CLUBS[i].id });
}
$('clubPrev').onclick = () => stepClub(-1);
$('clubNext').onclick = () => stepClub(1);

// --- Ekranlar ---

const player = () => state?.players.find((p) => p.id === me?.id);
const myTurn = () => state?.phase === 'play' && state.turn === me?.id && !flight;
const nameOf = (id) => state.players.find((p) => p.id === id)?.name || '';

const pickers = ['lobbyRound', 'waitRound'].map((id) => roundPicker($(id), (n) => link.send({ t: 'round', n })));

function show(screen) { document.body.dataset.screen = screen; }

function row(p, right, cls) {
  const li = document.createElement('li'), dot = document.createElement('i'), n = document.createElement('span'), r = document.createElement('em');
  li.style.setProperty('--c', p.color);
  li.classList.toggle('off', !p.on);
  n.textContent = p.id === me.id ? `${p.name} (sen)` : p.name;
  r.textContent = right;
  if (cls) r.className = cls;
  li.append(dot, n, r);
  return li;
}

function render() {
  if (!state || !me) return;
  const p = player();
  if (!p) return;
  const hole = HOLES[state.hole];
  for (const paint of pickers) paint(state.upcoming);
  const holeText = `${state.hole + 1}. delik, ${hole.name} · Par ${hole.par}`;

  if (state.phase === 'lobby') {
    $('lobbyCode').textContent = state.room;
    $('lobbyList').replaceChildren(...state.players.map((q) => row(q, q.on ? '' : 'koptu')));
    return show('lobby');
  }

  if (myTurn()) {
    const c = state.ctx, club = clubById(c.club), i = CLUBS.indexOf(club);
    $('turnHole').textContent = `${state.hole + 1}. delik · Par ${hole.par} · ${p.strokes + 1}. vuruş`;
    $('dist').textContent = c.dist < 20 ? c.dist.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : Math.round(c.dist);
    $('lie').textContent = LIE_NAMES[c.lie];
    $('climb').textContent = Math.abs(c.climb) < 0.3 ? 'Aynı seviyede' : `${Math.abs(c.climb).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} m ${c.climb > 0 ? 'yukarıda' : 'aşağıda'}`;
    $('wind').textContent = `${state.wind.speed.toLocaleString('tr-TR')} m/s`;
    $('clubName').textContent = club.name;
    $('clubReach').textContent = `tam güç ${metres(c.reach)}`;
    $('clubPrev').disabled = i === 0;
    $('clubNext').disabled = i === CLUBS.length - 1;
    $('mark').textContent = pct(c.mark);
    $('markPin').parentElement.style.setProperty('--m', `${c.mark * 100}%`);
    if (!dragging) aim = c.aim;
    paintAim();
    if (document.body.dataset.screen !== 'turn') { buzz([60, 60, 60]); closeSwing({ tell: false }); }
    return show('turn');
  }

  if (swing.open && !swing.practice && !flight) closeSwing({ tell: false });

  $('waitHole').textContent = holeText;
  const act = $('waitAct');
  act.hidden = true;
  let note = '', title = '';
  if (state.phase === 'gameEnd') {
    const best = Math.min(...state.players.map((q) => totalRel(q.scores)));
    note = 'Oyun bitti';
    title = state.players.length > 1 && totalRel(p.scores) === best ? 'Kazandın!' : `${relText(totalRel(p.scores))} ile bitirdin`;
    act.textContent = 'Yeniden oyna'; act.onclick = () => link.send({ t: 'start' }); act.hidden = false;
  } else if (state.phase === 'holeEnd') {
    const s = p.scores[state.hole];
    note = 'Delik bitti';
    title = s === null ? 'Sıradaki deliğe geçiliyor' : relText(s - hole.par, true);
    act.textContent = state.hole !== state.round.at(-1) ? 'Sıradaki delik' : 'Sonuçları göster';
    act.onclick = () => link.send({ t: 'next' }); act.hidden = false;
  } else if (flight) {
    note = flight.landed ? flight.note : 'Ekrana bak';
    title = flight.landed ? flight.title : 'Top yolda';
  } else if (p.away) {
    note = 'Bir süre hareketsiz kaldın';
    title = 'Sıran atlandı';
    act.textContent = 'Oyuna dön'; act.onclick = () => link.send({ t: 'back' }); act.hidden = false;
  } else if (p.done) {
    note = `Deliği ${p.strokes} vuruşta bitirdin`;
    title = 'Diğerleri oynuyor';
  } else if (state.turn) {
    note = state.phase === 'flight' ? 'Top yolda' : 'Sıra';
    title = nameOf(state.turn);
  } else title = 'Bekleniyor';
  $('waitNote').textContent = note;
  $('waitTitle').textContent = title;
  const sorted = [...state.players].sort((a, b) => totalRel(a.scores) - totalRel(b.scores));
  $('waitList').replaceChildren(...sorted.map((q) => {
    const rel = totalRel(q.scores);
    return row(q, q.scores.some((s) => s !== null) ? relText(rel) : '', `num rel ${relClass(rel)}`);
  }));
  show('wait');
}

const RESULT = {
  holed: (s) => (s.strokes === 1 ? ['Tek vuruşta', 'Hole in one!'] : [`${s.strokes} vuruşta`, 'Çukurda!']),
  water: () => ['1 ceza vuruşu', 'Suya düştü'],
  out: () => ['1 ceza vuruşu, aynı yerden tekrar', 'Saha dışı'],
};
function onShot(s) {
  if (s.player !== me.id) return;
  clearTimeout(swing.sent);
  swing.sent = setTimeout(() => closeSwing({ tell: false }), 1500);
  const f = flight = { landed: false };
  const [note, title] = RESULT[s.result]?.(s) || [`${metres(s.total)} gitti, ${metres(s.left)} kaldı`, LIE_NAMES[s.result]];
  setTimeout(() => {
    Object.assign(f, { landed: true, note, title });
    if (s.result === 'holed') buzz([60, 40, 60, 40, 200]);
    render();
  }, s.duration * 1000);
  setTimeout(() => { if (flight === f) { flight = null; render(); } }, s.duration * 1000 + 2500);
}

// --- Bağlantı ---

function banner(text) { $('banner').textContent = text || ''; $('banner').hidden = !text; }

function connect(room) {
  link = new Link({
    hello: () => ({ t: 'join', room, name: store.get('name'), hand: store.get('hand'), token: store.get(`token.${room}`) }),
    onStatus: (ok) => banner(ok ? '' : 'Bağlantı koptu, yeniden bağlanılıyor'),
    onMessage(m) {
      if (m.t === 'joined') { me = m; store.set(`token.${room}`, m.token); }
      else if (m.t === 'state') { state = m; render(); }
      else if (m.t === 'shot') onShot(m);
      else if (m.t === 'replaced') { link.close(); banner('Oyun bu telefonda başka bir sekmede açık'); }
      else if (m.t === 'error') {
        link.close(); link = null; me = null; state = null;
        $('joinError').textContent = m.text;
        $('joinError').hidden = false;
        show('join');
      }
    },
  });
}

// Oyun sırasında ekran kapanmasın, döndürünce sayfa dönmesin.
async function keepAwake() { try { if (!document.hidden) await navigator.wakeLock?.request('screen'); } catch { /* desteklenmiyor */ } }
async function goFullscreen() {
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('portrait');
  } catch { /* desteklenmiyor */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) closeSwing();
  else if (link) keepAwake();
});
// Kavrarken kenardan geri hareketi oyundan çıkarmasın.
window.addEventListener('popstate', () => { if (link) history.pushState(null, ''); });

$('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('joinError').hidden = true;
  const room = $('code').value.trim().toUpperCase();
  store.set('name', $('name').value.trim());
  store.set('hand', new FormData(e.target).get('hand'));
  document.activeElement?.blur();
  sound.unlock();
  goFullscreen();
  keepAwake();
  history.replaceState(null, '', `/play?oda=${room}`);
  history.pushState(null, '');
  const ok = sensor.ok || await startSensor();
  paintSettings();
  connect(room);
  if (!ok && mode === 'motion') {
    banner('Hareket sensörü bulunamadı. Vuruşu parmağınla yapabilirsin.');
    setTimeout(() => banner(''), 5000);
  }
});

$('start').onclick = () => link.send({ t: 'start' });

// --- Ayarlar ---

const LEVEL_HINT = {
  easy: 'Kısa bir salınım tam güç verir, bilek hataları neredeyse affedilir.',
  normal: 'Rahat bir golf salınımı tam güç verir. Bileği döndürmek topu saptırır.',
  pro: 'Tam güç için hızlı salla. Küçük bir bilek dönüşü bile topu saptırır.',
};
function paintSettings() {
  for (const [name, v] of [['level', level], ['mode', sensor.ok ? mode : 'touch']]) {
    const el = document.querySelector(`input[name=${name}][value=${v}]`);
    if (el) el.checked = true;
  }
  document.querySelector('input[name=mode][value=motion]').disabled = !sensor.ok;
  $('levelHint').textContent = LEVEL_HINT[level];
  $('sensorHint').textContent = sensor.ok ? '' : window.isSecureContext
    ? 'Bu cihazda jiroskop verisi alınamıyor.' : 'Sensör yalnızca https adresinde çalışır.';
}
document.querySelectorAll('[data-open=settings]').forEach((b) => { b.onclick = () => { paintSettings(); $('settings').showModal(); }; });
$('settings').addEventListener('change', (e) => {
  if (e.target.name === 'level' && LEVELS[e.target.value]) store.set('level', level = e.target.value);
  if (e.target.name === 'mode') store.set('mode', mode = e.target.value);
  paintSettings();
});
$('leave').onclick = () => {
  const room = state?.room;
  link?.send({ t: 'leave' });
  if (room) store.set(`token.${room}`, null);
  link = null;
  setTimeout(() => { location.href = '/'; }, 100);
};

$('code').value = (new URLSearchParams(location.search).get('oda') || '').toUpperCase().slice(0, 4);
$('name').value = store.get('name') || '';
if (store.get('hand') === 'left') document.querySelector('input[name=hand][value=left]').checked = true;
