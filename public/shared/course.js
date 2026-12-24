// Saha geometrisi. Sunucudaki fizik ve ekrandaki çizim aynı dosyayı kullanır,
// böylece top gördüğün zemine düşer.
//
// Koordinatlar: metre. Tee (0,0) noktasında, çukur -z yönünde. +x sağ, +y yukarı.
// Nişan açısı `a` radyan: yön = (sin a, -cos a); pozitif açı sağa döner.

export const CUP_RADIUS = 0.16; // Gerçeğinden büyük: telefonla putt atmak için pay.
export const BALL_RADIUS = 0.0215;
export const OUT_MARGIN = 70; // Saha dışında çizilen görsel pay.
export const ISLAND = 4.5; // Ada green'in kenarından kıyıya kalan şerit.
export const ROUND_SIZES = [3, 6, 9]; // Bir oyunda seçilebilen delik sayıları.

// İsteğe bağlı alanlar: rise = tee'den green'e yükselti (m, eksi ise iniş),
// woods = ağaç sıklığı çarpanı, gap = fairway ile ağaçlar arasındaki boşluk (m),
// island = green gölün ortasında bir ada.
// Aynı delikteki göllerin kıyıları arasında en az 17 m olmalı (heightAt bunu varsayar).
export const HOLES = [
  {
    name: 'Çamlık',
    par: 3,
    seed: 11,
    relief: 1.0,
    line: [[1, -78, 11], [5, -118, 13]],
    green: { x: 6, z: -138, rx: 14, rz: 11, rot: 0.25, tilt: [0.012, 0.018] },
    pin: [9, -140],
    bunkers: [
      { x: -10, z: -129, rx: 6, rz: 4, rot: 0.5 },
      { x: 22, z: -128, rx: 4.5, rz: 6, rot: 0.2 },
      { x: 14, z: -155, rx: 7, rz: 3.2, rot: -0.2 },
    ],
    water: [],
    bounds: [-55, 62, -185, 22],
  },
  {
    name: 'Dirsek',
    par: 4,
    seed: 27,
    relief: 1.5,
    line: [[0, -55, 13], [-5, -165, 18], [26, -232, 17], [82, -283, 13]],
    green: { x: 101, z: -298, rx: 14, rz: 12, rot: 0.7, tilt: [-0.018, 0.012] },
    pin: [104, -301],
    bunkers: [
      { x: -20, z: -216, rx: 8, rz: 5, rot: 0.9 },
      { x: 81, z: -308, rx: 5, rz: 4, rot: 0.1 },
      { x: 113, z: -284, rx: 4, rz: 6.5, rot: 0.6 },
    ],
    water: [{ x: 50, z: -168, rx: 21, rz: 32, rot: 0.35 }],
    bounds: [-70, 165, -350, 22],
  },
  {
    name: 'Göl Başı',
    par: 5,
    seed: 43,
    relief: 1.7,
    line: [[0, -55, 14], [14, -165, 18], [-16, -285, 19], [-10, -352, 16]],
    green: { x: 4, z: -432, rx: 16, rz: 12, rot: -0.2, tilt: [0.01, 0.02] },
    pin: [0, -435],
    bunkers: [
      { x: 38, z: -190, rx: 6, rz: 9, rot: -0.2 },
      { x: -44, z: -262, rx: 6, rz: 8, rot: 0.3 },
      { x: -17, z: -436, rx: 4.5, rz: 7, rot: 0.1 },
      { x: 10, z: -450, rx: 8, rz: 3.4, rot: 0.15 },
    ],
    water: [{ x: 14, z: -393, rx: 52, rz: 17, rot: 0.08 }],
    bounds: [-85, 95, -485, 22],
  },
  {
    name: 'Ada',
    par: 3,
    seed: 58,
    relief: 1.0,
    line: [[0, -38, 10], [1, -70, 10]],
    green: { x: 4, z: -125, rx: 15, rz: 17, rot: 0.1, tilt: [0.008, 0.012] },
    pin: [3, -130],
    bunkers: [
      { x: 20, z: -74, rx: 5, rz: 3.5, rot: 0.3 },
      { x: -8, z: -176, rx: 9, rz: 4, rot: -0.1 },
    ],
    water: [{ x: 4, z: -125, rx: 44, rz: 37, rot: 0.1 }],
    island: true,
    bounds: [-75, 82, -200, 22],
  },
  {
    name: 'Dar Boğaz',
    par: 4,
    seed: 71,
    relief: 1.3,
    woods: 1.7,
    gap: 5,
    line: [[0, -50, 10], [-6, -140, 11], [4, -225, 12], [2, -262, 11]],
    green: { x: 3, z: -292, rx: 13, rz: 12, rot: 0.3, tilt: [0.012, 0.014] },
    pin: [1, -295],
    bunkers: [
      { x: 21, z: -212, rx: 4.5, rz: 8, rot: 0.1 },
      { x: -14, z: -290, rx: 4, rz: 6.5, rot: 0.2 },
      { x: 19, z: -286, rx: 4, rz: 5.5, rot: -0.2 },
    ],
    water: [],
    bounds: [-60, 65, -345, 22],
  },
  {
    name: 'Yokuş',
    par: 4,
    seed: 86,
    relief: 1.3,
    rise: 13,
    line: [[0, -55, 13], [6, -150, 17], [-22, -225, 18], [-66, -272, 14]],
    green: { x: -90, z: -292, rx: 14, rz: 12, rot: -0.7, tilt: [0.014, -0.012] },
    pin: [-92, -295],
    bunkers: [
      { x: -34, z: -172, rx: 8, rz: 5, rot: -0.6 },
      { x: 22, z: -236, rx: 5.5, rz: 9, rot: -0.4 },
      { x: -72, z: -300, rx: 5, rz: 4, rot: -0.3 },
      { x: -101, z: -276, rx: 4, rz: 6, rot: -0.7 },
    ],
    water: [],
    bounds: [-155, 70, -345, 22],
  },
  {
    name: 'Kumluk',
    par: 3,
    seed: 102,
    relief: 0.9,
    rise: -7,
    line: [[0, -48, 9], [0, -74, 10]],
    green: { x: 1, z: -93, rx: 11, rz: 11.5, rot: 0, tilt: [-0.01, 0.014] },
    pin: [2, -96],
    bunkers: [
      { x: -15, z: -92, rx: 4.5, rz: 8, rot: 0.2 },
      { x: 17, z: -98, rx: 4.5, rz: 8, rot: 0.15 },
      { x: 1, z: -111, rx: 9, rz: 3.5, rot: 0.05 },
      { x: 13, z: -78, rx: 4.5, rz: 3, rot: -0.5 },
    ],
    water: [],
    bounds: [-55, 58, -150, 22],
  },
  {
    name: 'Çifte Göl',
    par: 5,
    seed: 119,
    relief: 1.5,
    line: [[0, -55, 14], [-18, -150, 18], [-4, -235, 18], [30, -315, 18], [34, -372, 15]],
    green: { x: 12, z: -434, rx: 15, rz: 12, rot: 0.3, tilt: [0.012, 0.016] },
    pin: [10, -437],
    bunkers: [
      { x: -42, z: -205, rx: 6, rz: 9, rot: -0.1 },
      { x: 57, z: -332, rx: 6, rz: 9, rot: -0.1 },
      { x: 31, z: -428, rx: 4, rz: 7, rot: 0.2 },
      { x: 5, z: -453, rx: 8, rz: 3.4, rot: 0.1 },
    ],
    water: [
      { x: 29, z: -178, rx: 17, rz: 27, rot: 0.1 },
      { x: -13, z: -370, rx: 22, rz: 34, rot: 0.15 },
    ],
    bounds: [-85, 100, -490, 22],
  },
  {
    // Güvenli yol gölün solundan dolanır; gölü aşan tam vuruş green'e yetişir.
    name: 'Kestirme',
    par: 4,
    seed: 134,
    relief: 1.1,
    line: [[0, -50, 13], [-32, -130, 17], [-40, -200, 18], [-34, -238, 16], [20, -228, 22]],
    green: { x: 28, z: -256, rx: 15, rz: 12, rot: -0.4, tilt: [-0.012, 0.014] },
    pin: [29, -258],
    bunkers: [
      { x: -8, z: -204, rx: 7, rz: 5, rot: 0.2 },
      { x: -50, z: -264, rx: 8, rz: 4, rot: 0.3 },
      { x: 52, z: -222, rx: 5, rz: 9, rot: 0.2 },
      { x: 23, z: -275, rx: 8, rz: 3.4, rot: -0.3 },
    ],
    water: [{ x: 21, z: -143, rx: 23, rz: 49, rot: 0.04 }],
    bounds: [-90, 92, -315, 22],
  },
];

const TEE = { hw: 4, hl: 5.5 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Kenarlara doğal bir kıvrım verir. terrain.js içindeki GLSL karşılığıyla aynı olmalı.
export const wobble = (x, z, s) =>
  Math.sin(x * 0.21 + z * 0.13 + s) * 0.6 + Math.sin(x * -0.17 + z * 0.29 + s * 1.7) * 0.4;

function sdEllipse(x, z, e) {
  const c = Math.cos(e.rot), s = Math.sin(e.rot);
  const dx = x - e.x, dz = z - e.z;
  const px = c * dx + s * dz, pz = -s * dx + c * dz;
  const k0 = Math.hypot(px / e.rx, pz / e.rz);
  const k1 = Math.hypot(px / (e.rx * e.rx), pz / (e.rz * e.rz));
  return k1 < 1e-6 ? -Math.min(e.rx, e.rz) : (k0 * (k0 - 1)) / k1;
}

function sdLine(x, z, line) {
  let d = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az, aw] = line[i], [bx, bz, bw] = line[i + 1];
    const ex = bx - ax, ez = bz - az;
    const h = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
    d = Math.min(d, Math.hypot(x - ax - ex * h, z - az - ez * h) - mix(aw, bw, h));
  }
  return d;
}

function sdTee(x, z) {
  const qx = Math.abs(x) - TEE.hw, qz = Math.abs(z) - TEE.hl;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}

export class Course {
  constructor(index) {
    this.index = index;
    this.hole = HOLES[index];
    const h = this.hole;
    const rnd = mulberry32(h.seed);
    this.waves = Array.from({ length: 5 }, (_, i) => {
      const len = [130, 85, 58, 40, 27][i];
      const ang = rnd() * Math.PI * 2;
      return {
        kx: (Math.cos(ang) * 2 * Math.PI) / len,
        kz: (Math.sin(ang) * 2 * Math.PI) / len,
        ph: rnd() * Math.PI * 2,
        amp: [1.3, 0.8, 0.5, 0.22, 0.1][i] * h.relief,
      };
    });
    this.teeH = this.#base(0, 0) + 0.7;
    for (const w of h.water) w.level = this.#waterLevel(w);
    this.greenH = h.island ? h.water[0].level + 1.1 : this.#base(h.green.x, h.green.z) + 0.5;
    this.trees = this.#plantTrees(rnd);
    this.#indexTrees();
    this.pin = { x: h.pin[0], z: h.pin[1] };
    this.pin.y = this.heightAt(this.pin.x, this.pin.z);
  }

  #base(x, z) {
    let y = 0;
    for (const w of this.waves) y += Math.sin(x * w.kx + z * w.kz + w.ph) * w.amp;
    if (this.hole.rise) y += this.hole.rise * smooth(10, -this.hole.green.z, -z);
    // Oyun koridorunun iki yanı hafifçe yükselir.
    const side = Math.min(sdLine(x, z, this.hole.line), sdEllipse(x, z, this.hole.green), sdTee(x, z));
    return y + smooth(12, 85, side) * 7 * this.hole.relief;
  }

  #waterLevel(w) {
    let lo = Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const c = Math.cos(w.rot), s = Math.sin(w.rot);
      const px = Math.cos(a) * w.rx, pz = Math.sin(a) * w.rz;
      lo = Math.min(lo, this.#base(w.x + c * px - s * pz, w.z + s * px + c * pz));
    }
    return lo - 0.5;
  }

  sdGreen(x, z) { return sdEllipse(x, z, this.hole.green) + wobble(x, z, 1.3) * 0.9; }
  sdFairway(x, z) { return sdLine(x, z, this.hole.line) + wobble(x * 0.5, z * 0.5, 4.1) * 2.2; }
  sdBunker(x, z) {
    let d = Infinity;
    for (const b of this.hole.bunkers) d = Math.min(d, sdEllipse(x, z, b));
    return d + wobble(x * 2.2, z * 2.2, 2.2) * 0.5;
  }
  #sdPond(x, z, w) {
    const d = sdEllipse(x, z, w) + wobble(x * 0.7, z * 0.7, 0.4) * 1.4;
    return this.hole.island ? Math.max(d, ISLAND - this.sdGreen(x, z)) : d;
  }
  sdWater(x, z) {
    let d = Infinity;
    for (const w of this.hole.water) d = Math.min(d, this.#sdPond(x, z, w));
    return d;
  }
  // En yakın gölün su seviyesi.
  waterLevelAt(x, z) {
    let best = Infinity, level = -Infinity;
    for (const w of this.hole.water) {
      const d = this.#sdPond(x, z, w);
      if (d < best) { best = d; level = w.level; }
    }
    return level;
  }

  heightAt(x, z) {
    const g = this.hole.green;
    let y = this.#base(x, z);

    for (const w of this.hole.water) {
      const d = this.#sdPond(x, z, w);
      if (d < 16) {
        y = mix(w.level + 0.45, y, smooth(1, 16, d));
        y = mix(w.level - 1.8, y, smooth(-5, 1.5, d));
      }
    }

    const dt = sdTee(x, z);
    if (dt < 14) y = mix(this.teeH, y, smooth(1.5, 14, dt));

    const dg = this.sdGreen(x, z);
    if (dg < 18) {
      const lx = x - g.x, lz = z - g.z;
      const top = this.greenH + (lx * g.tilt[0] + lz * g.tilt[1]) * 0.75
        + Math.sin(lx * 0.31 + this.hole.seed) * Math.sin(lz * 0.27 + 1) * 0.06;
      // Adada yamaç kısa sürer, yoksa green'in eteği suyun üstüne çıkar.
      y = mix(top, y, this.hole.island ? smooth(0.8, ISLAND + 1, dg) : smooth(1.5, 18, dg));
    }

    const db = this.sdBunker(x, z);
    if (db < 0) y -= smooth(0, -2.6, db) * 0.75;
    return y;
  }

  normalAt(x, z) {
    const e = 0.15;
    const nx = (this.heightAt(x - e, z) - this.heightAt(x + e, z)) / (2 * e);
    const nz = (this.heightAt(x, z - e) - this.heightAt(x, z + e)) / (2 * e);
    const l = Math.hypot(nx, 1, nz);
    return [nx / l, 1 / l, nz / l];
  }

  surfaceAt(x, z) {
    const [x0, x1, z0, z1] = this.hole.bounds;
    if (x < x0 || x > x1 || z < z0 || z > z1) return 'out';
    if (this.hole.water.length && this.sdWater(x, z) < 0) return 'water';
    if (this.sdBunker(x, z) < 0) return 'sand';
    const dg = this.sdGreen(x, z);
    if (dg < 0) return 'green';
    if (dg < 2.2) return 'fringe';
    if (sdTee(x, z) < 0) return 'tee';
    if (this.sdFairway(x, z) < 0) return 'fairway';
    return 'rough';
  }

  distToPin(x, z) { return Math.hypot(x - this.pin.x, z - this.pin.z); }

  // Oyuncuya varsayılan nişan: çukur menzildeyse çukur, değilse fairway üzerinde
  // o mesafeye düşen nokta.
  defaultAim(x, z, reach) {
    const toPin = this.distToPin(x, z);
    let tx = this.pin.x, tz = this.pin.z;
    if (toPin > reach * 1.02) {
      let best = Infinity;
      const line = this.hole.line;
      for (let i = 0; i < line.length - 1; i++) {
        for (let k = 0; k <= 20; k++) {
          const px = mix(line[i][0], line[i + 1][0], k / 20);
          const pz = mix(line[i][1], line[i + 1][1], k / 20);
          if (this.distToPin(px, pz) >= toPin - 5) continue;
          // Top yuvarlanmadan önce yere düşer; biraz kısasını hedefle.
          const miss = Math.abs(Math.hypot(px - x, pz - z) - reach * 0.9);
          if (miss < best) { best = miss; tx = px; tz = pz; }
        }
      }
    }
    return Math.atan2(tx - x, -(tz - z));
  }

  #plantTrees(rnd) {
    const [x0, x1, z0, z1] = this.hole.bounds;
    const trees = [];
    const cell = 8.5;
    const { woods = 1, gap = 9 } = this.hole;
    for (let gz = z0 - OUT_MARGIN + 8; gz < z1 + OUT_MARGIN - 8; gz += cell) {
      for (let gx = x0 - OUT_MARGIN + 8; gx < x1 + OUT_MARGIN - 8; gx += cell) {
        const x = gx + rnd() * cell, z = gz + rnd() * cell;
        const roll = rnd(), size = rnd(), kind = rnd(), turn = rnd();
        const corridor = Math.min(this.sdFairway(x, z), this.sdGreen(x, z) - 4, sdTee(x, z) - 3);
        if (corridor < gap) continue;
        if (this.sdBunker(x, z) < 4 || this.sdWater(x, z) < 4) continue;
        // Tee'nin arkasında kamera durur; önünde de vuruş koridoru açık kalır.
        if (Math.abs(x) < 13 + Math.max(0, z) * 0.6 && z > -60 && z < 55) continue;
        const clump = Math.sin(x * 0.06 + this.hole.seed) + Math.sin(z * 0.045 + x * 0.02);
        const density = clamp((0.2 + clump * 0.18 + smooth(9, 60, corridor) * 0.3) * woods, 0.03, 0.62 * woods);
        if (roll > density) continue;
        const pine = kind < 0.55 + Math.sin(z * 0.02 + this.hole.seed) * 0.25;
        const h = pine ? 8 + size * 7 : 6 + size * 4.5;
        trees.push({ x, z, y: this.heightAt(x, z), h, r: pine ? h * 0.23 : h * 0.36, pine, turn: turn * 6.28 });
      }
    }
    return trees;
  }

  #indexTrees() {
    this.treeCells = new Map();
    for (const t of this.trees) {
      for (let i = Math.floor((t.x - t.r) / 10); i <= Math.floor((t.x + t.r) / 10); i++) {
        for (let k = Math.floor((t.z - t.r) / 10); k <= Math.floor((t.z + t.r) / 10); k++) {
          const key = i * 4096 + k;
          if (!this.treeCells.has(key)) this.treeCells.set(key, []);
          this.treeCells.get(key).push(t);
        }
      }
    }
  }

  treesNear(x, z) {
    return this.treeCells.get(Math.floor(x / 10) * 4096 + Math.floor(z / 10));
  }
}
