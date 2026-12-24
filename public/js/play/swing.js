// Telefonun jiroskop verisinden golf vuruşu çıkarır.
//
// Telefon sopanın sapı gibi tutulur; uzun kenarı (gövde y ekseni) sopanın kendisidir.
// 1. Oyuncu durunca o andaki duruş "adres" kabul edilir ve sıfırlanır.
// 2. Jiroskop toplanarak sopanın adresten ne kadar açıldığı (theta) izlenir.
// 3. İnişte theta tekrar sıfırdan geçtiği an topa temas anıdır.
//    Güç = o andaki açısal hız, yüz açısı = sopanın kendi ekseninde ne kadar döndüğü.

const DEG = 180 / Math.PI;
const G = 9.81;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const wrap = (d) => d - 360 * Math.round(d / 360);

// Birim kuaterniyon [x,y,z,w]
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qRot = (q, v) => {
  const t = cross(q, v).map((c) => 2 * c);
  const u = cross(q, t);
  return [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]];
};
const qStep = (w, dt) => {
  const r = len(w), h = (r * dt) / 2, k = r > 1e-9 ? Math.sin(h) / r : dt / 2;
  return [w[0] * k, w[1] * k, w[2] * k, Math.cos(h)];
};

/**
 * Tarayıcılar rotationRate alanlarını farklı eksenlere bağlayabiliyor:
 * Chromium alpha,beta,gamma = x,y,z verir; bazıları z,x,y. Telefon yavaşça
 * hareket ederken yerçekimi yönündeki değişim hangisine uyuyorsa o seçilir.
 */
export class AxisGuard {
  constructor() {
    this.maps = [(r) => r, (r) => [r[1], r[2], r[0]]];
    this.err = [0, 0];
    this.windows = 0;
    this.pick = 0;
    this.start = null;
  }

  // r: ham [alpha, beta, gamma] rad/s, up: yerçekimi dahil ivme
  map(r, up, dt) {
    if (up && this.windows < 60) this.#learn(r, up, dt);
    return this.maps[this.pick](r);
  }

  #learn(r, up, dt) {
    const rate = len(r);
    if (Math.abs(len(up) - G) > 1 || rate > 5) { this.start = null; return; }
    if (!this.start) { this.start = { up: unit(up), q: [[0, 0, 0, 1], [0, 0, 0, 1]], t: 0, turn: 0 }; return; }
    const s = this.start;
    s.t += dt;
    s.turn += rate * dt;
    this.maps.forEach((m, i) => { s.q[i] = qMul(s.q[i], qStep(m(r), dt)); });
    if (s.t < 0.2) return;
    if (s.turn > 0.1) {
      const now = unit(up);
      // Dünya yönü sabit: q * şimdiki = başlangıç olmalı.
      s.q.forEach((q, i) => { const p = qRot(q, now); this.err[i] += len([p[0] - s.up[0], p[1] - s.up[1], p[2] - s.up[2]]) ** 2; });
      this.windows++;
      if (this.windows >= 5) this.pick = this.err[1] < this.err[0] * 0.4 ? 1 : 0;
    }
    this.start = null;
  }
}

const PROFILE = {
  full: { quiet: 0.35, start: 18, minBack: 28, minSpeed: 140 },
  putt: { quiet: 0.14, start: 4, minBack: 5, minSpeed: 28 },
};

export class SwingDetector {
  /** @param cb { onPhase(phase), onPose(theta, twist), onImpact({speed, twist, back}) } — açılar derece */
  constructor(cb) {
    this.cb = cb;
    this.phase = 'idle'; // idle | settle | ready | back | down
    this.last = null;
  }

  arm({ putter = false } = {}) {
    this.cfg = putter ? PROFILE.putt : PROFILE.full;
    this.quietFor = 0;
    this.last = null;
    this.#set('settle');
  }

  disarm() { this.#set('idle'); }

  #set(phase) {
    if (this.phase === phase) return;
    this.phase = phase;
    this.cb.onPhase?.(phase);
  }

  #address(up) {
    this.q = [0, 0, 0, 1];
    // Sopanın başı yere bakar: gövde y ekseninin aşağı bakan ucu.
    // Telefon yatay tutuluyorsa aşağıya en yakın eksen seçilir.
    const u = unit(up);
    let axis = 1;
    if (Math.abs(u[1]) < 0.35) axis = Math.abs(u[0]) > Math.abs(u[2]) ? 0 : 2;
    this.s0 = [0, 0, 0];
    this.s0[axis] = u[axis] > 0 ? -1 : 1;
    this.theta = 0;
    this.twist = 0;
    this.quietFor = 0;
  }

  /** @param t ms, w: gövde ekseninde rad/s [x,y,z], up: yerçekimi dahil ivme (durağanken yukarı) */
  sample(t, w, up) {
    if (this.phase === 'idle') return;
    const dt = this.last === null ? 0 : Math.min(0.05, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    const quiet = len(w) < this.cfg.quiet && Math.abs(len(up) - G) < 1.6;
    this.quietFor = quiet ? this.quietFor + dt : 0;

    if (this.phase === 'settle') {
      if (this.quietFor > 0.35) { this.#address(up); this.#set('ready'); this.cb.onPose?.(0, 0); }
      return;
    }

    const prev = { theta: this.theta, twist: this.twist };
    this.q = qMul(this.q, qStep(w, dt));
    const s = qRot(this.q, this.s0);
    const twist = 2 * Math.atan2(dot(this.q, this.s0), this.q[3]) * DEG;
    this.twist = wrap(twist);

    if (this.phase === 'ready') {
      if (this.quietFor > 0.3) { this.#address(up); return; }
      const open = Math.acos(Math.max(-1, Math.min(1, dot(this.s0, s)))) * DEG;
      if (open > this.cfg.start) {
        this.plane = unit(cross(this.s0, s));
        this.theta = this.top = open;
        this.peak = 0;
        this.speeds = [];
        this.#set('back');
      } else this.theta = open;
      this.cb.onPose?.(this.theta, this.twist);
      return;
    }

    // Vuruş düzleminde açı; 180°'yi aşan backswing için sarmadan izlenir.
    if (this.phase === 'back' && this.theta < 70 && this.theta >= this.top) this.plane = unit(cross(this.s0, s));
    const inX = dot(this.s0, s), inY = dot(this.plane, cross(this.s0, s));
    if (Math.hypot(inX, inY) > 0.35) this.theta = prev.theta + wrap(Math.atan2(inY, inX) * DEG - prev.theta);
    const speed = dt > 0 ? (prev.theta - this.theta) / dt : 0; // + iniş yönü
    this.cb.onPose?.(this.theta, this.twist);

    if (this.quietFor > 2.5 || (this.quietFor > 0.4 && Math.abs(this.theta) < this.cfg.start)) {
      this.#address(up);
      this.#set('ready');
      return;
    }

    if (this.phase === 'back') {
      this.top = Math.max(this.top, this.theta);
      if (this.top >= this.cfg.minBack && this.theta < this.top - Math.max(1.5, this.top * 0.08) && speed > this.cfg.minSpeed * 0.3) {
        this.low = this.theta;
        this.peak = 0;
        this.speeds = [];
        this.#set('down');
      } else if (this.theta < 0) { this.#settle(); return; }
    }

    if (this.phase === 'down') {
      this.low = Math.min(this.low, this.theta);
      this.peak = Math.max(this.peak, speed);
      this.speeds.push([t, speed]);
      while (this.speeds.length && t - this.speeds[0][0] > 80) this.speeds.shift();

      if (this.theta <= 0) {
        const f = prev.theta / ((prev.theta - this.theta) || 1);
        this.#impact(Math.max(...this.speeds.map((x) => x[1])), prev.twist + wrap(this.twist - prev.twist) * f);
      } else if (this.peak > this.cfg.minSpeed && speed < this.peak * 0.25 && this.theta < this.top * 0.5) {
        // Kol tam adrese dönmeden yavaşladıysa da vuruş sayılır, biraz güç kaybıyla.
        this.#impact(this.peak * 0.85, this.twist);
      } else if (this.theta > this.low + 6) {
        this.top = Math.max(this.theta, this.cfg.minBack); // Vazgeçip yeniden kaldırdı
        this.#set('back');
      }
    }
  }

  #settle() { this.quietFor = 0; this.#set('settle'); }

  #impact(speed, twist) {
    if (speed < this.cfg.minSpeed) return this.#settle();
    const back = this.top;
    this.#set('idle');
    this.cb.onImpact?.({ speed, twist, back });
  }
}

// --- Ölçülen hareketi vuruşa çevirme ---

export const LEVELS = {
  easy: { name: 'Kolay', full: 600, putt: 290, twist: 0.12 },
  normal: { name: 'Normal', full: 800, putt: 330, twist: 0.28 },
  pro: { name: 'Zor', full: 1050, putt: 370, twist: 0.5 },
};

// Kişisel ayar: oyuncunun kendi rahat vuruşları Normal zorluktaki başvuru hızı olur,
// Kolay ve Zor aynı oranda kayar. Ayar puttu CAL_PUTT metre için istenir.
export const CAL_SWINGS = 3;
export const CAL_PUTT = 5;
const CAL_LIMIT = { full: [350, 1700], putt: [150, 700] };
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const within = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

/** @param speeds {full:[°/sn], putt:[°/sn]}, puttPower: CAL_PUTT metrelik puttun gerektirdiği güç */
export const calibrate = ({ full, putt }, puttPower) => ({
  full: Math.round(within(median(full), CAL_LIMIT.full)),
  putt: Math.round(within(median(putt) / puttPower, CAL_LIMIT.putt)),
});
// Kayıtlı metni okur; bozuksa ayar yok sayılır.
export function readCal(text) {
  try {
    const c = JSON.parse(text);
    return ['full', 'putt'].every((k) => c[k] >= CAL_LIMIT[k][0] && c[k] <= CAL_LIMIT[k][1]) ? { full: c.full, putt: c.putt } : null;
  } catch { return null; }
}

export function toShot({ speed, twist }, level, putter, cal = null) {
  const l = LEVELS[level] || LEVELS.normal, kind = putter ? 'putt' : 'full';
  const power = Math.min(1.12, speed / (cal ? (l[kind] * cal[kind]) / LEVELS.normal[kind] : l[kind]));
  const dead = putter ? 2 : 4, cap = putter ? 6 : 15;
  const raw = Math.sign(twist) * Math.max(0, Math.abs(twist) - dead) * l.twist;
  return { power, face: Math.max(-cap, Math.min(cap, raw)) };
}
