import test from 'node:test';
import assert from 'node:assert/strict';
import { SwingDetector, AxisGuard, LEVELS, calibrate, readCal, toShot } from '../public/js/play/swing.js';

const D = Math.PI / 180;
const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
const axis = (v, deg) => { const l = Math.hypot(...v), s = Math.sin((deg * D) / 2) / l; return [v[0] * s, v[1] * s, v[2] * s, Math.cos((deg * D) / 2)]; };
const rot = (q, v) => mul(mul(q, [...v, 0]), conj(q)).slice(0, 3);
const ease = (t) => t * t * (3 - 2 * t);

// Dünya: +y yukarı, hedef -x. Oyuncu -z yönüne bakar, sopa öne ve aşağı eğik.
// Telefonun üst kenarı (gövde +y) sopanın başına bakar.
const ADDRESS = axis([1, 0, 0], -145);
const shaft = rot(ADDRESS, [0, 1, 0]);
const PLANE = (() => { const n = [0, -shaft[2], shaft[1]]; const l = Math.hypot(...n); return n.map((c) => c / l); })();

/** keys: [süre sn, theta, twist] hedefleri; aradaki geçiş yumuşak. hz örnekleme. */
function* swingData(keys, { hz = 60, noise = 0.01, seed = 1 } = {}) {
  let r = seed;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647 - 0.5; };
  const pose = (theta, twist) => mul(mul(axis(PLANE, theta), axis(shaft, twist)), ADDRESS);
  let t = 0, th = 0, tw = 0, q = pose(0, 0);
  const sub = 8, dt = 1 / hz;
  for (const [dur, th1, tw1 = 0, linear] of keys) {
    const n = Math.round(dur * hz);
    for (let i = 1; i <= n; i++) {
      // Jiroskop örnekleme aralığındaki ortalama hızı verir.
      const w = [0, 0, 0];
      for (let k = 1; k <= sub; k++) {
        const f = (i - 1 + k / sub) / n, e = linear ? f : ease(f);
        const q2 = pose(th + (th1 - th) * e, tw + (tw1 - tw) * e);
        const d = mul(conj(q), q2), s = d[3] < 0 ? -1 : 1;
        for (let c = 0; c < 3; c++) w[c] += (2 * s * d[c]) / dt;
        q = q2;
      }
      t += dt * 1000;
      const up = rot(conj(q), [0, 9.81, 0]);
      yield { t, w: w.map((c) => c + rnd() * noise), up: up.map((c) => c + rnd() * 0.1) };
    }
    th = th1; tw = tw1;
  }
}

function run(keys, { putter = false, ...opt } = {}) {
  const phases = [], hits = [];
  let maxTheta = 0;
  const det = new SwingDetector({ onPhase: (p) => phases.push(p), onPose: (a) => { maxTheta = Math.max(maxTheta, a); }, onImpact: (h) => hits.push(h) });
  det.arm({ putter });
  for (const s of swingData(keys, opt)) det.sample(s.t, s.w, s.up);
  return { phases, hits, maxTheta };
}

const near = (v, want, tol, msg) => assert.ok(Math.abs(v - want) <= tol, `${msg}: ${v.toFixed(1)} beklenen ${want}±${tol}`);

test('tam vuruş: tek temas, hız doğru ölçülür', () => {
  // 200° backswing, sonra sabit 800°/sn iniş ve devam
  const { hits, phases, maxTheta } = run([[0.6, 0], [0.8, 200], [0.4, -120, 0, true], [0.4, -150]]);
  assert.equal(hits.length, 1);
  near(hits[0].speed, 800, 40, 'hız');
  near(hits[0].twist, 0, 3, 'yüz');
  near(maxTheta, 200, 8, 'tepe');
  assert.deepEqual(phases, ['settle', 'ready', 'back', 'down', 'idle']);
});

test('tepede duraklama vuruşu bozmaz', () => {
  const { hits } = run([[0.6, 0], [0.8, 170], [1.2, 170], [0.3, -100, 0, true], [0.3, -120]]);
  assert.equal(hits.length, 1);
  near(hits[0].speed, 900, 50, 'hız');
});

test('yüz açısı: açık yüz sağa (+), kapalı yüz sola (-)', () => {
  // Yukarıdan bakınca saat yönünde dönüş = aşağı bakan sopa ekseninde pozitif
  const open = run([[0.6, 0], [0.8, 150], [0.3, -90, 20, true], [0.3, -120, 20]]);
  const shut = run([[0.6, 0], [0.8, 150], [0.3, -90, -20, true], [0.3, -120, -20]]);
  near(open.hits[0].twist, 12.5, 4, 'açık');
  near(shut.hits[0].twist, -12.5, 4, 'kapalı');
});

test('putt: yavaş ve kısa hareket yakalanır', () => {
  const { hits } = run([[0.7, 0], [0.7, 22], [0.35, -20, 0, true], [0.4, -24]], { putter: true });
  assert.equal(hits.length, 1);
  near(hits[0].speed, 120, 10, 'hız');
});

test('hazırlık salınımı (waggle) vuruş sayılmaz', () => {
  const { hits, phases } = run([[0.6, 0], [0.4, 14], [0.4, -8], [0.4, 0], [0.8, 0], [1.2, 40], [1.4, 0], [0.8, 0]]);
  assert.equal(hits.length, 0);
  assert.equal(phases.at(-1), 'ready');
});

test('adrese tam dönmeyen kol da topa vurur', () => {
  const { hits } = run([[0.6, 0], [0.8, 160], [0.35, 18], [0.6, 16]]);
  assert.equal(hits.length, 1);
  assert.ok(hits[0].speed > 350);
});

test('durmadan vuruş başlamaz', () => {
  const { phases, hits } = run([[0.5, 40], [0.5, -40], [0.5, 40], [0.5, -40]]);
  assert.deepEqual(phases, ['settle']);
  assert.equal(hits.length, 0);
});

test('AxisGuard z,x,y sıralı tarayıcıyı fark eder, x,y,z olanı bozmaz', () => {
  const wander = [[0.4, 0], [0.8, 50, 30], [0.8, -30, -40], [0.8, 40, 20], [0.8, 0, 0], [0.8, 45, -30]];
  for (const swapped of [false, true]) {
    const guard = new AxisGuard();
    let out;
    for (const s of swingData(wander)) {
      const raw = swapped ? [s.w[2], s.w[0], s.w[1]] : s.w; // alpha=z, beta=x, gamma=y
      out = [guard.map(raw, s.up, 1 / 60), s.w];
    }
    assert.equal(guard.pick, swapped ? 1 : 0, `swapped=${swapped}`);
    assert.deepEqual(out[0], out[1]);
  }
});

test('toShot: güç ve yüz sınırlanır, küçük bilek hatası affedilir', () => {
  assert.equal(toShot({ speed: 800, twist: 3 }, 'normal', false).power, 1);
  assert.equal(toShot({ speed: 800, twist: 3 }, 'normal', false).face + 0, 0);
  assert.equal(toShot({ speed: 5000, twist: 170 }, 'pro', false).power, 1.12);
  assert.equal(toShot({ speed: 5000, twist: 170 }, 'pro', false).face, 15);
  assert.ok(toShot({ speed: 800, twist: 24 }, 'easy', false).face < toShot({ speed: 800, twist: 24 }, 'pro', false).face);
});

test('kişisel ayar: oyuncunun kendi vuruşu %100, ayar puttu istenen güç olur', () => {
  const cal = calibrate({ full: [620, 560, 900], putt: [70, 95, 80] }, 0.4);
  assert.deepEqual(cal, { full: 620, putt: 200 }); // Ortanca: tek sert vuruş ayarı bozmaz
  assert.equal(toShot({ speed: 620, twist: 0 }, 'normal', false, cal).power, 1);
  assert.equal(toShot({ speed: 80, twist: 0 }, 'normal', true, cal).power, 0.4);
  // Zorluk seviyeleri ayarla birlikte aynı oranda kayar
  const ratio = (level) => toShot({ speed: 300, twist: 0 }, level, false, cal).power / toShot({ speed: 300, twist: 0 }, level, false).power;
  for (const level of Object.keys(LEVELS)) near(ratio(level), 800 / 620, 0.001, level);
  assert.equal(toShot({ speed: 800, twist: 0 }, 'normal', false, null).power, 1);
});

test('kişisel ayar: aşırı değerler sınırlanır, bozuk kayıt yok sayılır', () => {
  assert.deepEqual(calibrate({ full: [150, 160, 170], putt: [600, 600, 600] }, 0.4), { full: 350, putt: 700 });
  assert.deepEqual(readCal('{"full":620,"putt":200}'), { full: 620, putt: 200 });
  for (const bad of [null, '', 'x', 'null', '{}', '{"full":0,"putt":200}', '{"full":"a","putt":200}']) assert.equal(readCal(bad), null);
});
