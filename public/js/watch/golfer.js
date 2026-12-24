// Golfçü ve karakterleri. Gövde ortaktır; karakter baş, aksesuar ve renkleri değiştirir.
import * as THREE from 'three';
import { characterId } from '../../shared/characters.js';

const ball = (r, w = 18, h = 14) => new THREE.SphereGeometry(r, w, h);
const dome = (r, part = 0.5) => new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI * part);
const rod = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const ring = (r, t) => new THREE.TorusGeometry(r, t, 8, 24).rotateX(Math.PI / 2);

// k.head / k.back / k.hip: başa, sırta (gövdeyle döner), kalçaya parça ekler.
// Yüz +x'e bakar. k.cap: oyuncu renginden türeyen malzeme.
const eyes = (k, x = 0.108, z = 0.042) => { for (const s of [-1, 1]) k.head(ball(0.014, 10, 8), '#1d2220', [x, 0.052, s * z]); };
const face = (k, skin) => {
  k.head(ball(0.115).scale(1, 1.12, 0.92), skin, [0.01, 0.03, 0]);
  k.head(ball(0.022, 10, 8), skin, [0.127, 0.025, 0]);
  eyes(k);
};
const hair = (k, color) => k.head(ball(0.12).scale(1, 1.02, 0.98), color, [-0.014, 0.045, 0]);
const peak = (k, mat, y) => k.head(new THREE.CylinderGeometry(0.1, 0.1, 0.014, 18, 1, false, 0, Math.PI), mat, [0.075, y, 0]);

const LOOKS = {
  klasik: {
    skin: '#d9a37c', trousers: '#26352f',
    build(k) {
      face(k, this.skin);
      hair(k, '#4a3020');
      k.head(dome(0.128, 0.48).scale(1.02, 1, 0.98), k.cap, [0.002, 0.052, 0]);
      peak(k, k.cap, 0.092);
    },
  },
  usta: {
    skin: '#e2b592', trousers: '#7a6a50', shoe: '#4a3626',
    build(k) {
      face(k, this.skin);
      hair(k, '#dfe2de');
      k.head(ball(0.085).scale(0.8, 0.95, 0.95), '#eceeea', [0.062, -0.055, 0]);
      for (const s of [-1, 1]) k.head(ball(0.03, 10, 8).scale(0.7, 0.5, 1.3), '#eceeea', [0.118, -0.004, s * 0.026], [s * 0.35, 0, 0]);
      k.head(ball(0.142).scale(1.08, 0.42, 1), '#6d5c43', [0.012, 0.112, 0], [0, 0, -0.14]);
      k.head(new THREE.CylinderGeometry(0.095, 0.095, 0.016, 18, 1, false, 0, Math.PI), '#5b4c37', [0.08, 0.092, 0], [0, 0, -0.16]);
    },
  },
  sampiyon: {
    skin: '#8d5a3b', trousers: '#8d5a3b',
    build(k) {
      face(k, this.skin);
      hair(k, '#1f1613');
      k.head(ball(0.05, 12, 10), '#1f1613', [-0.128, 0.085, 0]);
      k.head(new THREE.CapsuleGeometry(0.036, 0.17, 4, 10), '#1f1613', [-0.19, -0.02, 0], [0, 0, -0.42]);
      k.head(rod(0.127, 0.127, 0.04, 24).scale(1, 1, 0.96), k.cap, [0, 0.108, 0]);
      peak(k, k.cap, 0.094);
      k.hip(rod(0.18, 0.25, 0.27, 24).scale(1, 1, 1.4), '#f4f6f0', [0, -0.05, 0]);
    },
  },
  korsan: {
    skin: '#c98d64', trousers: '#33261d', shoe: '#1b1512',
    build(k) {
      face(k, this.skin);
      hair(k, '#2a1b14');
      k.head(ball(0.08).scale(0.8, 0.9, 0.95), '#2a1b14', [0.058, -0.052, 0]);
      k.head(ball(0.024, 10, 8).scale(0.6, 1, 1), '#111413', [0.112, 0.053, 0.042]);
      k.head(ring(0.119, 0.006), '#111413', [0.002, 0.066, 0], [-0.25, 0, 0]);
      // Üç köşeli şapka
      k.head(dome(0.125).scale(1, 0.85, 0.95), '#191d1f', [0, 0.095, 0]);
      const brim = rod(0.235, 0.12, 0.085, 3).rotateY(Math.PI / 2);
      k.head(brim, '#191d1f', [0.01, 0.125, 0]);
      k.head(rod(0.24, 0.236, 0.012, 3).rotateY(Math.PI / 2), '#ffc72c', [0.01, 0.169, 0]);
      k.head(ring(0.02, 0.005).rotateX(Math.PI / 2), '#ffc72c', [0, -0.035, 0.108]);
      k.hip(ring(0.155, 0.032).scale(0.95, 1, 1.08), '#c8102e', [0, 0.07, 0]);
    },
  },
  robot: {
    skin: '#9aa6ab', trousers: '#57666c', shoe: '#3c474c', glove: '#57666c',
    build(k) {
      k.head(box(0.21, 0.2, 0.21), '#c3cdd1', [0.005, 0.04, 0]);
      k.head(box(0.02, 0.075, 0.17), '#12201f', [0.108, 0.06, 0]);
      for (const s of [-1, 1]) {
        k.head(ball(0.018, 10, 8), k.glow('#57f0df'), [0.118, 0.062, s * 0.042]);
        k.head(rod(0.035, 0.035, 0.03).rotateX(Math.PI / 2), '#57666c', [0, 0.04, s * 0.118]);
      }
      k.head(box(0.02, 0.012, 0.09), '#57666c', [0.108, -0.02, 0]);
      k.head(rod(0.006, 0.006, 0.11), '#57666c', [0, 0.19, 0]);
      k.head(ball(0.024, 10, 8), k.glow('#ff4b3e'), [0, 0.25, 0]);
      k.back(box(0.09, 0.2, 0.2), '#8a979c', [-0.15, 0.3, 0]);
    },
  },
  astronot: {
    skin: '#e8ecec', trousers: '#e8ecec', shoe: '#8b979c', glove: '#c9d1d3',
    build(k) {
      k.head(ball(0.165, 24, 18), '#f3f5f4', [0, 0.04, 0]);
      k.head(ball(0.15, 24, 18).scale(0.8, 0.8, 0.92), k.shine('#d99a1c'), [0.066, 0.045, 0]);
      k.head(ring(0.1, 0.024), '#aeb8bb', [0, -0.1, 0]);
      for (const s of [-1, 1]) k.head(rod(0.035, 0.035, 0.03).rotateX(Math.PI / 2), '#aeb8bb', [-0.01, 0.04, s * 0.165]);
      k.back(box(0.16, 0.36, 0.3), '#dfe4e4', [-0.2, 0.3, 0]);
      for (const s of [-1, 1]) k.back(rod(0.045, 0.045, 0.32), '#aeb8bb', [-0.3, 0.3, s * 0.075]);
    },
  },
  tilki: {
    skin: '#d9702b', trousers: '#3a2f2a', shoe: '#2b211d', glove: '#2b211d',
    build(k) {
      k.head(ball(0.12).scale(1, 1.02, 1.05), '#d9702b', [0, 0.03, 0]);
      k.head(ball(0.1).scale(0.8, 0.72, 1.1), '#f6ead9', [0.045, -0.01, 0]);
      k.head(new THREE.ConeGeometry(0.058, 0.15, 12).rotateZ(-Math.PI / 2), '#f0c9a0', [0.145, 0.002, 0]);
      k.head(ball(0.02, 10, 8), '#1d1512', [0.218, 0.005, 0]);
      eyes(k, 0.108, 0.05);
      for (const s of [-1, 1]) {
        k.head(new THREE.ConeGeometry(0.052, 0.14, 10).scale(0.6, 1, 1), '#d9702b', [-0.015, 0.165, s * 0.075], [s * 0.22, 0, 0]);
        k.head(new THREE.ConeGeometry(0.026, 0.06, 10).scale(0.62, 1, 1), '#2b211d', [-0.015, 0.208, s * 0.0845], [s * 0.22, 0, 0]);
      }
      k.hip(new THREE.CapsuleGeometry(0.075, 0.3, 6, 12), '#d9702b', [-0.27, -0.06, 0], [0, 0, -0.95]);
      k.hip(ball(0.078, 14, 10).scale(1, 1.25, 1), '#f6ead9', [-0.43, -0.17, 0], [0, 0, -0.95]);
    },
  },
  panda: {
    skin: '#23282a', trousers: '#23282a', shoe: '#23282a', glove: '#23282a',
    build(k) {
      k.head(ball(0.14).scale(1, 0.95, 1.08), '#f6f7f4', [0, 0.04, 0]);
      k.head(ball(0.06, 14, 10).scale(0.8, 0.75, 1.05), '#ffffff', [0.115, 0.0, 0]);
      k.head(ball(0.02, 10, 8).scale(0.8, 0.8, 1.2), '#23282a', [0.162, 0.018, 0]);
      for (const s of [-1, 1]) {
        k.head(ball(0.034, 12, 10).scale(0.55, 1.15, 0.9), '#23282a', [0.115, 0.058, s * 0.058], [s * 0.5, 0, 0]);
        k.head(ball(0.011, 8, 6), '#ffffff', [0.135, 0.064, s * 0.056]);
        k.head(ball(0.05, 12, 10).scale(0.6, 1, 1), '#23282a', [-0.01, 0.158, s * 0.098]);
      }
      k.hip(ball(0.055, 12, 10), '#f6f7f4', [-0.17, 0.02, 0]);
    },
  },
};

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
    this.base = { skin: L('#ffffff'), trousers: L('#ffffff'), shoe: L('#ffffff'), glove: L('#ffffff') };
    const { skin, trousers, shoe, glove } = this.base, steel = L('#cfd6d8', { emissive: '#3a4042' });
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
    this.cap = L('#ffffff');
    this.costumes = new Map();
    this.addMesh = add;

    // Kollar ve sopa
    this.arms = [0, 1].map(() => add(this.body, new THREE.CylinderGeometry(0.042, 0.055, 1, 10), skin));
    this.sleeves = [0, 1].map(() => add(this.body, new THREE.CylinderGeometry(0.066, 0.078, 1, 10), this.shirt));
    this.hands = add(this.body, new THREE.SphereGeometry(0.062, 12, 8), glove);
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
    this.wear();
    this.swing(0);
  }

  wear(char) {
    const id = characterId(char), look = LOOKS[id];
    if (this.char === id) return;
    this.char = id;
    if (!this.costumes.has(id)) this.costumes.set(id, this.#sew(look));
    for (const [key, parts] of this.costumes) for (const g of parts) g.visible = key === id;
    const { skin, trousers, shoe, glove } = this.base;
    skin.color.set(look.skin);
    trousers.color.set(look.trousers);
    shoe.color.set(look.shoe || '#f2f2ec');
    glove.color.set(look.glove || '#f7f7f2');
  }

  #sew(look) {
    const mats = new Map(), groups = { head: new THREE.Group(), back: new THREE.Group(), hip: new THREE.Group() };
    this.head.add(groups.head);
    this.twist.add(groups.back);
    groups.hip.position.set(-0.88, 0.86, 0);
    this.body.add(groups.hip);
    const mat = (m) => {
      if (typeof m !== 'string') return m;
      if (!mats.has(m)) mats.set(m, new THREE.MeshLambertMaterial({ color: m }));
      return mats.get(m);
    };
    const k = {
      cap: this.cap,
      glow: (c) => new THREE.MeshBasicMaterial({ color: c }),
      shine: (c) => new THREE.MeshPhongMaterial({ color: c, specular: '#fff2c8', shininess: 70, emissive: '#3a2400' }),
    };
    for (const [name, g] of Object.entries(groups)) k[name] = (geo, m, p, r) => this.addMesh(g, geo, mat(m), p, r);
    look.build(k);
    return Object.values(groups);
  }

  set(player, club) {
    this.wear(player.char);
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
