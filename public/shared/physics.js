// Top fiziği: uçuş (sürüklenme + Magnus), sekme, yuvarlanma, çukur.
// Sunucu bir vuruşu baştan sona hesaplar, ekranlara hazır yörünge gönderir.
import { BALL_RADIUS, CUP_RADIUS, ISLAND, mulberry32 } from './course.js';
import { CLUBS, lieFactor } from './clubs.js';

const G = 9.81;
const DT = 1 / 120;
const SAMPLE_EVERY = 4; // 30 örnek/sn
const AERO = 0.01869; // 0.5 * rho * A / m
const MAX_TIME = 45;
const DEG = Math.PI / 180;

// e: sekme oranı, grip: sekmede kaybolan yatay hız, roll: yuvarlanma yavaşlaması (m/s²)
const GROUND = {
  tee: { e: 0.34, grip: 0.24, roll: 1.9 },
  fairway: { e: 0.34, grip: 0.24, roll: 1.9 },
  fringe: { e: 0.3, grip: 0.28, roll: 1.2 },
  green: { e: 0.26, grip: 0.3, roll: 0.65 },
  rough: { e: 0.2, grip: 0.45, roll: 4.8 },
  sand: { e: 0.05, grip: 0.8, roll: 12 },
  out: { e: 0.2, grip: 0.45, roll: 4.8 },
};

const launchSpeed = (club, power) => {
  if (club.putter) return Math.sqrt(2 * GROUND.green.roll * club.maxRoll) * power;
  // Üs, menzili güçle aşağı yukarı doğru orantılı yapar: %50 güç ≈ yarı mesafe.
  return club.speed * Math.pow(power, 0.62);
};

/**
 * @param shot { course, from:{x,z}, surface, club, power, aim, face, wind:{x,z}, seed }
 *   aim: radyan, face: derece (+ sağa açık yüz)
 * @returns { path:[x,y,z,...], step, duration, events, end:{x,z}, result, carry, total, apex }
 *   result: 'holed' | 'water' | 'out' | zemin adı
 */
export function simulateShot({ course, from, surface, club, power, aim, face = 0, wind = { x: 0, z: 0 }, seed = 1 }) {
  const rnd = mulberry32(seed);
  const pin = course.pin;
  const speed = launchSpeed(club, power) * lieFactor(club, surface);
  const az = aim + face * (club.putter ? 0.5 : 0.7) * DEG;
  const launch = club.putter ? 0 : club.launch * DEG;
  const fx = Math.sin(az), fz = -Math.cos(az);

  let x = from.x, z = from.z, y = course.heightAt(x, z) + BALL_RADIUS;
  let vx = fx * speed * Math.cos(launch), vy = speed * Math.sin(launch), vz = fz * speed * Math.cos(launch);

  // Spin vektörü: geri spin + yüz açısından gelen yana yatıklık.
  const tilt = Math.max(-32, Math.min(32, face * 1.7)) * DEG;
  let spin = club.putter ? 0 : (club.spin * Math.PI) / 30 * (surface === 'rough' ? 0.6 : 1);
  const sx = -fz * Math.cos(tilt), sy = -Math.sin(tilt), sz = fx * Math.cos(tilt);

  const path = [];
  const events = [];
  let rolling = !!club.putter;
  let result = null, carry = null, apex = 0;
  let lastDry = { x, z };
  let inCanopy = null, lipped = false;
  const y0 = y;
  let t = 0, n = 0;
  const push = () => path.push(+x.toFixed(3), +y.toFixed(3), +z.toFixed(3));
  push();

  while (t < MAX_TIME && !result) {
    if (rolling) {
      const s = course.surfaceAt(x, z);
      const g = GROUND[s] || GROUND.rough;
      const nrm = course.normalAt(x, z);
      const v = Math.hypot(vx, vz);
      const ax = nrm[0] * nrm[1] * G, az2 = nrm[2] * nrm[1] * G;
      if (v < 0.06 && Math.hypot(ax, az2) < g.roll) break;
      const drop = v > 1e-6 ? Math.min(g.roll * DT, v) / v : 0;
      vx += ax * DT - vx * drop;
      vz += az2 * DT - vz * drop;
      x += vx * DT;
      z += vz * DT;
      y = course.heightAt(x, z) + BALL_RADIUS;
      vy = 0;
    } else {
      const rx = vx - wind.x, ry = vy, rz = vz - wind.z;
      const v = Math.hypot(rx, ry, rz) || 1e-6;
      const S = (BALL_RADIUS * spin) / v;
      const cd = 0.23 + 0.18 * Math.min(S, 0.8);
      const cl = Math.min(0.3, 0.46 * Math.pow(S, 0.42));
      const kd = AERO * cd * v, kl = AERO * cl * v;
      vx += (-kd * rx + kl * (sy * rz - sz * ry)) * DT;
      vy += (-kd * ry + kl * (sz * rx - sx * rz) - G) * DT;
      vz += (-kd * rz + kl * (sx * ry - sy * rx)) * DT;
      spin *= 1 - DT / 22;
      x += vx * DT;
      y += vy * DT;
      z += vz * DT;
      apex = Math.max(apex, y - y0);

      const ground = course.heightAt(x, z) + BALL_RADIUS;
      if (y <= ground) {
        y = ground;
        if (carry === null) carry = Math.hypot(x - from.x, z - from.z);
        const s = course.surfaceAt(x, z);
        const g = GROUND[s] || GROUND.rough;
        const nrm = course.normalAt(x, z);
        const vn = vx * nrm[0] + vy * nrm[1] + vz * nrm[2];
        if (vn < 0 && s !== 'water') {
          const e = g.e * (1 - Math.min(0.45, -vn / 60));
          let tx = vx - vn * nrm[0], ty = vy - vn * nrm[1], tz = vz - vn * nrm[2];
          const vt = Math.hypot(tx, ty, tz) || 1e-6;
          // Geri spin ilk sekmelerde topu tutar, wedge'lerde geriye çekebilir.
          const bite = spin * BALL_RADIUS * (s === 'green' ? 0.2 : s === 'sand' ? 0 : 0.09);
          const keep = (vt * (1 - g.grip) - bite) / vt;
          const k = Math.max(keep, -0.12);
          tx *= k; ty *= k; tz *= k;
          const out = -vn * e;
          vx = tx + nrm[0] * out;
          vy = ty + nrm[1] * out;
          vz = tz + nrm[2] * out;
          spin *= 0.4;
          if (-vn > 1.2) events.push({ t: +t.toFixed(2), type: s === 'sand' ? 'sand' : 'bounce', v: +Math.min(1, -vn / 18).toFixed(2) });
          if (out < 0.55) { rolling = true; vy = 0; }
        }
      }

      // Ağaçlar
      const near = course.treesNear(x, z);
      let canopy = null;
      if (near) {
        for (const tr of near) {
          const dx = x - tr.x, dz = z - tr.z, d = Math.hypot(dx, dz), up = y - tr.y;
          if (up < 0 || up > tr.h) continue;
          if (d < 0.3 && up < tr.h * 0.6) {
            const k = d || 1e-3, nx = dx / k, nz = dz / k, vn = vx * nx + vz * nz;
            if (vn < 0) {
              vx = (vx - 1.5 * vn * nx) * 0.5; vz = (vz - 1.5 * vn * nz) * 0.5; vy *= 0.5;
              events.push({ t: +t.toFixed(2), type: 'trunk', v: 1 });
            }
          } else {
            const f = up / tr.h;
            const r = tr.pine ? (f > 0.18 ? tr.r * (1 - f) * 1.15 : 0)
              : tr.r * Math.sqrt(Math.max(0, 1 - ((f - 0.64) / 0.36) ** 2));
            if (d < r) canopy = tr;
          }
        }
      }
      if (canopy) {
        const k = Math.exp(-DT * 7);
        vx *= k; vy *= k; vz *= k;
        if (canopy !== inCanopy) {
          const a = (rnd() - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a);
          [vx, vz] = [(c * vx - s * vz) * 0.72, (s * vx + c * vz) * 0.72];
          vy *= 0.72;
          events.push({ t: +t.toFixed(2), type: 'tree', v: 0.6 });
        }
      }
      inCanopy = canopy;
    }

    // Çukur ve bayrak direği
    const px = pin.x - x, pz = pin.z - z, dp = Math.hypot(px, pz), above = y - pin.y;
    const v = Math.hypot(vx, vy, vz);
    if (dp < CUP_RADIUS && above < 0.12) {
      if (v < 2.6) { result = 'holed'; x = pin.x; z = pin.z; y = pin.y - 0.08; }
      else if (!lipped) { vx *= 0.7; vz *= 0.7; lipped = true; events.push({ t: +t.toFixed(2), type: 'lip', v: 0.5 }); }
    } else if (!rolling && dp < 0.12 && above > 0 && above < 2.2 && !lipped) {
      vx *= -0.12; vz *= -0.12; vy *= 0.3; lipped = true;
      events.push({ t: +t.toFixed(2), type: 'trunk', v: 0.8 });
    }

    if (!result) {
      const ground = course.heightAt(x, z);
      const s = course.surfaceAt(x, z);
      if (s === 'water') {
        const level = course.waterLevelAt(x, z);
        if (y <= level + BALL_RADIUS || (rolling && ground < level)) {
          result = 'water'; y = level;
          if (carry === null) carry = Math.hypot(x - from.x, z - from.z);
        }
      } else if (s === 'out') {
        if (rolling || y <= ground + 0.05) result = 'out';
      } else lastDry = { x, z };
    }

    t += DT;
    if (++n % SAMPLE_EVERY === 0 || result) push();
  }
  push();

  if (!result) {
    result = course.surfaceAt(x, z);
    if (result === 'water' || result === 'out') result = 'rough';
  }
  if (result === 'water' || result === 'holed') {
    events.push({ t: +t.toFixed(2), type: result === 'water' ? 'splash' : 'holed', v: 1 });
  }
  const total = Math.hypot(x - from.x, z - from.z);
  return {
    path, step: DT * SAMPLE_EVERY, duration: (path.length / 3 - 1) * DT * SAMPLE_EVERY,
    events, end: { x, z }, lastDry, result,
    carry: carry ?? 0, total, apex,
  };
}

// Suya giden top: kıyıdan, vuruşun geldiği yöne doğru kuru ve düz bir noktaya bırakılır.
// Adayı aşan top adaya bırakılmaz, yoksa ıskalamak ödül olur.
export function dropPoint(course, lastDry, from) {
  const dx = from.x - lastDry.x, dz = from.z - lastDry.z, len = Math.hypot(dx, dz) || 1;
  for (let d = 2.5; d < len; d += 1) {
    const x = lastDry.x + (dx / len) * d, z = lastDry.z + (dz / len) * d;
    const s = course.surfaceAt(x, z);
    if (course.hole.island && course.sdGreen(x, z) < ISLAND + 1) continue;
    if (s !== 'water' && s !== 'out' && s !== 'sand' && course.normalAt(x, z)[1] > 0.97) return { x, z };
  }
  return { x: from.x, z: from.z };
}

// --- Menzil tablosu: düz, rüzgârsız sahada her sopanın %100 güçteki toplam mesafesi ---

const FLAT = {
  pin: { x: 1e6, y: 0, z: 1e6 }, hole: { water: [] },
  heightAt: () => 0, normalAt: () => [0, 1, 0], surfaceAt: () => 'fairway', treesNear: () => undefined,
};
const reachCache = new Map();

export function clubReach(club, surface = 'fairway', power = 1) {
  if (club.putter) return club.maxRoll * power * power;
  const f = lieFactor(club, surface);
  const key = `${club.id}:${f}:${power.toFixed(3)}`;
  if (!reachCache.has(key)) {
    // Zemin etkisi hıza uygulanır; sekme/yuvarlanma düz fairway kabul edilir.
    const boosted = { ...club, speed: club.speed * f };
    reachCache.set(key, simulateShot({ course: FLAT, from: { x: 0, z: 0 }, surface: 'tee', club: boosted, power, aim: 0 }).total);
  }
  return reachCache.get(key);
}

// Verilen mesafe için gereken güç (ekrandaki "hedef güç" işareti).
export function powerFor(club, surface, dist) {
  if (club.putter) return Math.min(1, Math.sqrt(dist / club.maxRoll));
  let lo = 0.05, hi = 1.1;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (clubReach(club, surface, mid) < dist) lo = mid; else hi = mid;
  }
  return Math.min(1, (lo + hi) / 2);
}

export function suggestClub(surface, dist) {
  const putter = CLUBS[CLUBS.length - 1];
  if (surface === 'green' || (surface === 'fringe' && dist < 14)) return putter;
  const usable = CLUBS.filter((c) => !c.putter
    && (c.id !== 'dr' || surface === 'tee')
    && !(surface === 'sand' && (c.id === '3w' || c.id === '5i'))
    && !(surface === 'rough' && c.id === '3w'));
  for (let i = usable.length - 1; i >= 0; i--) if (clubReach(usable[i], surface) >= dist * 0.98) return usable[i];
  return usable[0];
}
