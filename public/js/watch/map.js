// Kuşbakışı delik haritası.
import { HOLES } from '../../shared/course.js';

const COLORS = {
  tee: [120, 178, 78], fairway: [111, 166, 83], fringe: [128, 186, 88], green: [160, 212, 112],
  rough: [66, 112, 54], sand: [239, 223, 174], water: [58, 122, 140], out: [44, 82, 44],
};

export class HoleMap {
  constructor(canvas) { this.canvas = canvas; this.g = canvas.getContext('2d'); this.hole = -1; }

  load(course) {
    if (this.hole === course.index) return;
    this.hole = course.index;
    const h = HOLES[course.index];
    // Oynanan bölgeyi çerçevele; geniş rough kenarlarını kırp.
    const xs = [0, h.green.x, ...h.line.map((l) => l[0]), ...h.bunkers.map((b) => b.x), ...h.water.map((w) => w.x)];
    const pad = 34;
    this.x0 = Math.max(h.bounds[0], Math.min(...xs) - pad);
    const x1 = Math.min(h.bounds[1], Math.max(...xs) + pad);
    this.z0 = h.green.z - 34;
    const z1 = 16;
    this.k = 620 / (z1 - this.z0);
    const w = Math.round((x1 - this.x0) * this.k), H = 620, s = 2;
    this.canvas.width = w; this.canvas.height = H;
    const small = document.createElement('canvas');
    small.width = Math.ceil(w / s); small.height = Math.ceil(H / s);
    const sg = small.getContext('2d'), img = sg.createImageData(small.width, small.height);
    for (let j = 0; j < small.height; j++) for (let i = 0; i < small.width; i++) {
      const c = COLORS[course.surfaceAt(this.x0 + ((i + 0.5) * s) / this.k, this.z0 + ((j + 0.5) * s) / this.k)];
      img.data.set([c[0], c[1], c[2], 255], (j * small.width + i) * 4);
    }
    sg.putImageData(img, 0, 0);
    this.base = small;
    this.pin = course.pin;
  }

  draw({ balls, aim }) {
    if (!this.base) return;
    const { g, k } = this, X = (x) => (x - this.x0) * k, Z = (z) => (z - this.z0) * k;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, 0, 0, this.canvas.width, this.canvas.height);
    if (aim) {
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.setLineDash([10, 9]);
      g.beginPath(); g.moveTo(X(aim.x), Z(aim.z));
      g.lineTo(X(aim.x + Math.sin(aim.a) * aim.reach), Z(aim.z - Math.cos(aim.a) * aim.reach)); g.stroke();
      g.setLineDash([]);
    }
    const px = X(this.pin.x), pz = Z(this.pin.z);
    g.strokeStyle = '#0d2219'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, pz); g.lineTo(px, pz - 34); g.stroke();
    g.fillStyle = '#ffc72c'; g.beginPath(); g.moveTo(px, pz - 35); g.lineTo(px + 24, pz - 26); g.lineTo(px, pz - 17); g.fill();
    for (const b of balls) {
      g.beginPath(); g.arc(X(b.x), Z(b.z), 9, 0, 7);
      g.fillStyle = b.color; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
    }
  }
}
