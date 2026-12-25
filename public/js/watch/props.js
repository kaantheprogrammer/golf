// Sahadaki nesneler: ağaçlar, çim tutamları, bayrak.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CUP_RADIUS } from '../../shared/course.js';

const paint = (geo, hex) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
};
const lump = (geo, amount) => {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + Math.sin(x * 5.1 + y * 3.7) * Math.sin(z * 4.3 + y * 2.9) * amount;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return geo;
};

// Birim ağaçlar: yükseklik 1, taç yarıçapı 1 (fizikteki taç şekliyle aynı).
const pineGeo = () => mergeGeometries([
  paint(new THREE.CylinderGeometry(0.07, 0.11, 0.3, 6).translate(0, 0.13, 0), '#6b4a30'),
  paint(new THREE.ConeGeometry(1, 0.42, 9).translate(0, 0.37, 0), '#2d5a2c'),
  paint(new THREE.ConeGeometry(0.77, 0.38, 9).rotateY(0.4).translate(0, 0.57, 0), '#356733'),
  paint(new THREE.ConeGeometry(0.5, 0.36, 8).rotateY(0.9).translate(0, 0.82, 0), '#3f763a'),
]);
const roundGeo = (lite) => mergeGeometries([
  paint(new THREE.CylinderGeometry(0.07, 0.12, 0.5, 6).translate(0, 0.22, 0), '#735338'),
  paint(lump(new THREE.IcosahedronGeometry(1, lite ? 1 : 2), 0.13).scale(0.92, 0.31, 0.92).translate(0, 0.61, 0), '#4c7f30'),
  paint(lump(new THREE.IcosahedronGeometry(0.62, 1), 0.12).scale(1, 0.34, 1).translate(0.18, 0.8, -0.1), '#5c933a'),
  paint(lump(new THREE.IcosahedronGeometry(0.5, 1), 0.12).scale(1, 0.34, 1).translate(-0.42, 0.7, 0.28), '#548a36'),
]);

export function buildTrees(course, ground, lite) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // Kameranın dibindeki dallar görüşü kapatmasın: yaklaştıkça elenir.
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n{ float fade = smoothstep(2.5, 6., length(vViewPosition)); if (fract(dot(floor(gl_FragCoord.xy), vec2(.7549, .5698))) > fade) discard; }');
  };
  const o = new THREE.Object3D(), c = new THREE.Color();
  // Bölge bölge kümelenir ki kameranın ve gölgenin görmediği ağaçlar hiç çizilmesin.
  const CELL = 100, geos = { true: pineGeo(), false: roundGeo(lite) }, clumps = new Map();
  for (const t of course.trees) {
    const key = `${t.pine}:${Math.floor(t.x / CELL)}:${Math.floor(t.z / CELL)}`;
    if (!clumps.has(key)) clumps.set(key, []);
    clumps.get(key).push(t);
  }
  for (const list of clumps.values()) {
    const mesh = new THREE.InstancedMesh(geos[list[0].pine], mat, list.length);
    list.forEach((t, i) => {
      o.position.set(t.x, ground(t.x, t.z) - 0.1, t.z);
      o.rotation.y = t.turn;
      o.scale.set(t.r, t.h, t.r);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      const v = (t.turn * 7.3) % 1;
      mesh.setColorAt(i, c.setRGB(0.86 + v * 0.34, 0.9 + v * 0.2, 0.8 + v * 0.2));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = !lite;
    mesh.renderOrder = -1; // Önce ağaçlar: arkalarındaki zemin deseni hesaplanmaz
    group.add(mesh);
  }
  return group;
}

// Topun çevresindeki rough'a serpilen çim tutamları; top yer değiştirince yeniden dizilir.
export class Tufts {
  constructor(count) {
    const blades = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.BufferGeometry(), lean = 0.09 + (i % 3) * 0.04;
      // Her yaprak iki yönlü çizilir; normal hep yukarı bakar ki çim zeminle aynı ışığı alsın.
      const L = [-0.014, 0, 0], R = [0.014, 0, 0], T = [0, 0.8 + (i % 2) * 0.3, lean], lo = [0.17, 0.3, 0.08], hi = [0.3, 0.47, 0.13];
      g.setAttribute('position', new THREE.Float32BufferAttribute([...L, ...R, ...T, ...R, ...L, ...T], 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute([...lo, ...lo, ...hi, ...lo, ...lo, ...hi], 3));
      g.rotateY(i * 1.26).translate(Math.sin(i * 2.4) * 0.07, 0, Math.cos(i * 2.4) * 0.07);
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3));
      blades.push(g);
    }
    this.mesh = new THREE.InstancedMesh(mergeGeometries(blades), new THREE.MeshLambertMaterial({ vertexColors: true }), count);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.count = count;
  }

  scatter(course, ground, cx, cz) {
    if (this.at && Math.hypot(cx - this.at[0], cz - this.at[1]) < 4 && this.course === course) return;
    this.at = [cx, cz];
    this.course = course;
    const o = new THREE.Object3D();
    let n = 0;
    for (let i = 0; i < this.count * 2 && n < this.count; i++) {
      const a = Math.random() * Math.PI * 2, r = 1.2 + Math.sqrt(Math.random()) * 30;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (course.surfaceAt(x, z) !== 'rough' || course.sdFairway(x, z) < 2) continue;
      o.position.set(x, ground(x, z) - 0.01, z);
      o.rotation.y = Math.random() * 6.28;
      const s = 0.12 + Math.random() * 0.2;
      o.scale.set(1.3, s, 1.3);
      o.updateMatrix();
      this.mesh.setMatrixAt(n++, o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Flag {
  constructor() {
    this.group = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.CircleGeometry(CUP_RADIUS, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0a1510', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(CUP_RADIUS * 0.94, CUP_RADIUS * 1.12, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f4f6ef', polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    cup.position.y = rim.position.y = 0.012;
    this.pole = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.5, 8).translate(0, 1.25, 0), new THREE.MeshLambertMaterial({ color: '#f6f6f0', emissive: '#555550' }));
    stick.castShadow = true;
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.52, 10, 1).translate(0.425, 0, 0), new THREE.MeshLambertMaterial({ color: '#ffc72c', emissive: '#6b4a00', side: THREE.DoubleSide }));
    this.cloth.position.y = 2.22;
    this.cloth.castShadow = true;
    this.pole.add(stick, this.cloth);
    this.group.add(cup, rim, this.pole);
  }

  place(x, y, z, wind) {
    this.group.position.set(x, y, z);
    this.wind = wind;
    this.cloth.rotation.y = Math.atan2(-wind.z, wind.x);
  }

  update(t, camera) {
    // Uzaktan seçilebilsin diye mesafeyle büyür.
    const d = camera.position.distanceTo(this.group.position);
    this.pole.scale.setScalar(Math.min(3.6, Math.max(1, d / 42)));
    const p = this.cloth.geometry.attributes.position, s = this.wind?.speed || 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin(x * 7 - t * (3 + s)) * 0.09 * x * (0.5 + s * 0.15));
    }
    p.needsUpdate = true;
  }
}
