// Sahadaki nesneler: ağaçlar, çim tutamları, bayrak, golfçü.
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
  for (const pine of [true, false]) {
    const list = course.trees.filter((t) => t.pine === pine);
    const mesh = new THREE.InstancedMesh(pine ? pineGeo() : roundGeo(lite), mat, list.length);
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

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/**
 * Yerel eksen: top (0,0,0), hedef -z. Sağ elli oyuncu topun solunda durup +x'e bakar.
 * swing(theta): sopanın adresten açıklığı (derece), telefonun ölçtüğü açının aynısı.
 */
export class Golfer {
  constructor() {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const L = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
    this.shirt = L('#ffffff');
    const skin = L('#d9a37c'), trousers = L('#26352f'), shoe = L('#f2f2ec'), steel = L('#cfd6d8', { emissive: '#3a4042' });
    const add = (parent, geo, mat, p, r) => {
      const m = new THREE.Mesh(geo, mat);
      if (p) m.position.set(...p);
      if (r) m.rotation.set(...r);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    // Bacaklar
    for (const s of [-1, 1]) {
      const leg = add(this.body, new THREE.CapsuleGeometry(0.082, 0.62, 4, 10), trousers, [-0.86, 0.46, s * 0.17], [s * 0.1, 0, 0.05]);
      leg.scale.set(1.05, 1, 1);
      add(this.body, new THREE.SphereGeometry(0.1, 12, 8).scale(1.35, 0.5, 0.75), shoe, [-0.82, 0.05, s * 0.21]);
    }
    add(this.body, new THREE.SphereGeometry(0.17, 14, 10).scale(0.95, 0.8, 1.05), trousers, [-0.88, 0.86, 0]);

    // Gövde kalçadan öne eğik döner
    this.torso = new THREE.Group();
    this.torso.position.set(-0.88, 0.9, 0);
    this.lean = new THREE.Group();
    this.lean.rotation.z = -0.5;
    this.torso.add(this.lean);
    this.twist = new THREE.Group();
    this.lean.add(this.twist);
    this.body.add(this.torso);
    add(this.twist, new THREE.CapsuleGeometry(0.165, 0.3, 6, 14).scale(0.86, 1, 1.16), this.shirt, [0, 0.27, 0]);
    this.shoulders = [-1, 1].map((s) => {
      const o = add(this.twist, new THREE.SphereGeometry(0.085, 12, 8), this.shirt, [0.03, 0.47, s * 0.2]);
      return o;
    });
    // Baş vuruş boyunca topa bakar
    const head = new THREE.Group();
    head.position.set(0.02, 0.68, 0);
    this.lean.add(head);
    this.head = head;
    add(head, new THREE.CylinderGeometry(0.05, 0.06, 0.12, 10), skin, [0, -0.09, 0]);
    add(head, new THREE.SphereGeometry(0.115, 18, 14).scale(1, 1.12, 0.92), skin, [0.01, 0.03, 0]);
    this.cap = L('#ffffff');
    add(head, new THREE.SphereGeometry(0.124, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48).scale(1.02, 1, 0.96), this.cap, [0.005, 0.05, 0]);
    add(head, new THREE.CylinderGeometry(0.1, 0.1, 0.014, 18, 1, false, 0, Math.PI), this.cap, [0.075, 0.062, 0]);

    // Kollar ve sopa
    this.arms = [0, 1].map(() => add(this.body, new THREE.CylinderGeometry(0.042, 0.055, 1, 10), skin));
    this.sleeves = [0, 1].map(() => add(this.body, new THREE.CylinderGeometry(0.066, 0.078, 1, 10), this.shirt));
    this.hands = add(this.body, new THREE.SphereGeometry(0.062, 12, 8), L('#f7f7f2'));
    this.club = new THREE.Group();
    this.body.add(this.club);
    this.shaft = add(this.club, new THREE.CylinderGeometry(0.009, 0.012, 1, 6).translate(0, -0.5, 0), steel);
    add(this.club, new THREE.CylinderGeometry(0.018, 0.015, 0.26, 8).translate(0, 0.02, 0), L('#1b1f1e'));
    this.heads = {
      wood: add(this.club, new THREE.SphereGeometry(0.062, 14, 10).scale(1.25, 0.72, 1).translate(0.035, 0, 0.03), L('#22282b')),
      iron: add(this.club, new THREE.BoxGeometry(0.1, 0.062, 0.022).translate(0.03, 0.008, 0), steel),
      putter: add(this.club, new THREE.BoxGeometry(0.13, 0.034, 0.045).translate(0.02, 0, 0), L('#aeb7ba')),
    };

    this.pivot = V(-0.6, 1.3, 0);
    this.down = this.pivot.clone().negate().normalize();
    this.reach = this.pivot.length();
    this.theta = 0;
    this.swing(0);
  }

  set(player, club) {
    this.shirt.color.set(player.color);
    this.cap.color.set(player.color).lerp(new THREE.Color('#ffffff'), 0.82);
    this.body.scale.x = player.hand === 'left' ? -1 : 1;
    const kind = club.putter ? 'putter' : club.id === 'dr' || club.id === '3w' ? 'wood' : 'iron';
    for (const [k, m] of Object.entries(this.heads)) m.visible = k === kind;
  }

  swing(theta, face = 0) {
    this.theta = theta;
    const rad = Math.PI / 180;
    const arm = Math.max(-125, Math.min(118, theta * 0.6)) * rad, shaft = Math.max(-265, Math.min(255, theta)) * rad;
    const dir = (a) => this.down.clone().multiplyScalar(Math.cos(a)).add(V(0, 0, Math.sin(a)));
    const armLen = 0.6, hand = this.pivot.clone().addScaledVector(dir(arm), armLen);
    const sd = dir(shaft), len = this.reach - armLen - 0.03;

    this.twist.rotation.y = -arm * 0.55;
    this.head.rotation.y = theta < 0 ? Math.min(1.1, -arm * 0.6) : 0;
    this.hands.position.copy(hand);
    this.body.updateMatrixWorld(true);
    this.shoulders.forEach((s, i) => {
      const from = this.body.worldToLocal(s.getWorldPosition(V(0, 0, 0)));
      this.#span(this.arms[i], from, hand);
      this.#span(this.sleeves[i], from, from.clone().lerp(hand, 0.42));
    });

    this.club.position.copy(hand);
    // Sopa -y boyunca uzanır; yüzü hedefe bakacak şekilde kurulur.
    const y = sd.clone().negate(), z = dir(shaft + Math.PI / 2), x = V(0, 0, 0).crossVectors(y, z);
    this.club.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.club.rotateY(-face * rad);
    this.shaft.scale.y = len;
    for (const m of Object.values(this.heads)) m.position.y = -len;
  }

  #span(mesh, a, b) {
    const d = b.clone().sub(a), l = d.length();
    mesh.position.copy(a).addScaledVector(d, 0.5);
    mesh.scale.y = l;
    mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(l));
  }
}
