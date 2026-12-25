// 3B sahne: saha yükleme, vuruş oynatma ve kameralar.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { Course, HOLES, BALL_RADIUS } from '../../shared/course.js';
import { clubById } from '../../shared/clubs.js';
import { isContest } from '../../shared/modes.js';
import { simulateShot } from '../../shared/physics.js';
import { buildTerrain, buildSky, SUN, HAZE } from './terrain.js';
import { buildTrees, Tufts, Flag } from './props.js';
import { Golfer } from './golfer.js';
import * as sound from '../sound.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dirOf = (a) => V(Math.sin(a), 0, -Math.cos(a));
const INTRO = 5.2;
const DOTS = 26;
// Kare hızı ihtiyaca göre değişir; boşta tam hız ekran kartını ve fanları boşuna yorar.
const FPS = { action: 60, tour: 30, wait: 20 };
const FPS_SOFT = { action: 12, tour: 3, wait: 3 }; // Ekran kartı yoksa çizimi işlemci yapar
const SLEEP = 180e3; // Bu kadar süre hiçbir şey olmazsa çizim durur, son kare ekranda kalır
const MAX_PIXELS = 2.1e6; // Yaklaşık 1920x1080; 4K ekranda dört kat piksel çizilmez

// Tarayıcı ekran kartını kullanamıyorsa WebGL yazılımla, yani işlemciyle çalışır.
function isSoftware() {
  const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software|basic render/i.test(name);
}

export class Stage {
  constructor(canvas, { onShotEnd, onLive }) {
    this.onShotEnd = onShotEnd;
    this.onLive = onLive;
    this.soft = isSoftware();
    this.lite = this.soft || matchMedia('(pointer: coarse)').matches;
    this.fps = this.soft ? FPS_SOFT : FPS;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.soft });
    this.quality = this.soft ? 0.5 : 1; // Çözünürlük çarpanı; yavaş cihazda düşer
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.soft;
    this.renderer.shadowMap.autoUpdate = false; // Ne zaman yenileneceğine #shadows karar verir
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(HAZE, 0.00105);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 3000);
    this.camPos = V(0, 30, 40);
    this.camLook = V(0, 0, -60);

    this.scene.add(new THREE.HemisphereLight('#d7ecff', '#6d7f45', 1.7));
    this.sun = new THREE.DirectionalLight('#ffeccb', 3.1);
    this.sun.castShadow = !this.soft;
    this.sun.shadow.mapSize.setScalar(this.lite ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);

    this.sky = buildSky();
    this.scene.add(this.sky);
    this.flag = new Flag();
    this.golfer = new Golfer();
    this.golfer.group.visible = false;
    this.tufts = new Tufts(this.soft ? 300 : this.lite ? 1300 : 3600);
    this.scene.add(this.flag.group, this.golfer.group, this.tufts.mesh);

    this.ballGeo = new THREE.SphereGeometry(1, 20, 14);
    this.balls = new Map();

    this.trail = new Line2(new LineGeometry(), new LineMaterial({ color: '#ffffff', linewidth: 4, transparent: true, opacity: 0.85, depthWrite: false }));
    this.trail.visible = false;
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);

    const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthTest: false });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), dotMat, DOTS);
    this.dots.frustumCulled = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc72c', transparent: true, opacity: 0.95, depthTest: false }));
    this.pointer = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.75, 4).rotateX(Math.PI).translate(0, 0.38, 0), new THREE.MeshBasicMaterial({ color: '#ffc72c', depthTest: false, transparent: true }));
    this.guides = new THREE.Group();
    this.guides.add(this.dots, this.ring, this.pointer);
    this.guides.visible = false;
    this.scene.add(this.guides);

    this.hole = -1;
    this.state = null;
    this.shot = null;
    this.pose = { target: 0, face: 0, at: 0 };
    this.clock = performance.now();
    this.time = 0;
    this.introLeft = 0;
    this.busyUntil = 0;
    this.wokeAt = this.clock;
    addEventListener('resize', () => { this.resize(); this.wake(); });
    for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => this.wake(), { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
    this.resize();
    this.#schedule();
  }

  // --- Kare zamanlaması ---

  // Bir şey oldu: uyuyorsa çizimi başlatır. busy: bu kadar ms boyunca tam hız gerekir.
  wake(busy = 0) {
    this.wokeAt = performance.now();
    if (busy) {
      this.busyUntil = Math.max(this.busyUntil, this.wokeAt + busy);
      clearTimeout(this.timer); // Düşük hızdaki uzun bekleyişi kes
      this.timer = null;
    }
    if (!this.timer && !this.queued) this.#schedule(0);
  }

  #rate(now) {
    if ((this.shot && !this.shot.ended) || this.introLeft > 0 || this.moving || now < this.busyUntil) return this.fps.action;
    return this.state?.phase === 'play' || this.state?.phase === 'flight' ? this.fps.wait : this.fps.tour;
  }

  #schedule(delay) {
    const now = performance.now();
    this.target = this.#rate(now);
    if (delay === undefined) {
      if (this.target !== this.fps.action && now - this.wokeAt > SLEEP) { this.timer = null; return; }
      // Tam hızda zamanlayıcı kare kaçırtabilir, yalnızca ekran yenilemesi izlenir.
      // Düşük hızda requestAnimationFrame'in kendi bekleme payı düşülür.
      delay = this.target === FPS.action ? 0 : 1000 / this.target - (now - this.clock) - 9;
    }
    const next = () => {
      this.timer = null;
      this.queued = true;
      requestAnimationFrame(() => {
        this.queued = false;
        // 120/144 Hz ekranlarda ara kareler atlanır.
        if (performance.now() - this.clock > 750 / this.target) this.frame();
        this.#schedule();
      });
    };
    if (delay > 2) this.timer = setTimeout(next, delay); else next();
  }

  resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, this.lite ? 1.5 : 2);
    this.renderer.setPixelRatio(Math.min(dpr, Math.sqrt(MAX_PIXELS / (w * h))) * this.quality);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w > h ? 48 : 64;
    // Dikey ekranda alttaki pano golfçüyü örtmesin: görüntüyü yukarı kaydır.
    if (h > w) this.camera.setViewOffset(w, h, 0, h * 0.2, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  loadHole(i) {
    if (this.hole === i) return;
    this.hole = i;
    this.course = new Course(i);
    if (this.world) {
      this.scene.remove(this.world);
      this.world.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); if (o.isInstancedMesh) o.dispose(); });
    }
    this.terrain = buildTerrain(this.course, this.lite);
    this.ground = this.terrain.heightOnMesh;
    this.world = new THREE.Group();
    this.world.add(this.terrain.group, buildTrees(this.course, this.ground, this.lite), this.#teeMarkers(), this.#stakes());
    this.scene.add(this.world);
    // Tanıtım uçuşunun geçtiği eğri: green'den tee'ye.
    const pts = [this.course.pin, ...[...HOLES[i].line].reverse().map(([x, z]) => ({ x, z })), { x: 0, z: 2 }];
    this.path = new THREE.CatmullRomCurve3(pts.map((p) => V(p.x, 0, p.z)));
  }

  #teeMarkers() {
    const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: '#ffc72c' });
    for (const x of [-2.6, 2.6]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), mat);
      m.position.set(x, this.ground(x, -0.9) + 0.055, -0.9);
      m.castShadow = true;
      g.add(m);
    }
    return g;
  }

  // Saha sınırını gösteren beyaz kazıklar.
  #stakes() {
    const [x0, x1, z0, z1] = HOLES[this.hole].bounds, pts = [];
    for (let z = z0; z <= z1; z += 14) pts.push([x0, z], [x1, z]);
    for (let x = x0; x <= x1; x += 14) pts.push([x, z0], [x, z1]);
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1, 0.09).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), pts.length);
    const o = new THREE.Object3D();
    pts.forEach(([x, z], i) => { o.position.set(x, this.ground(x, z), z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    return m;
  }

  // --- Oda durumundan sahneye ---

  setState(s) {
    const prev = this.state;
    this.state = s;
    this.wake(600);
    const newHole = this.hole !== s.hole;
    this.loadHole(s.hole);
    if (s.phase === 'play' && (newHole || prev?.phase === 'lobby' || prev?.phase === 'gameEnd')) this.introLeft = INTRO;
    if (s.phase !== 'flight') this.shot = null;
    this.flag.place(this.course.pin.x, this.ground(this.course.pin.x, this.course.pin.z), this.course.pin.z, s.wind);
    if (s.armed) this.introLeft = 0;
    // Kısa puttta direk çukuru kapatmasın.
    if (s.phase !== 'flight') this.flag.pole.visible = !(s.ctx?.club === 'pt' && s.ctx.dist < 4);

    const inPlay = s.phase === 'play' || s.phase === 'flight';
    const seen = new Set();
    for (const p of s.players) {
      if (!p.ball || !inPlay || (p.done && !isContest(s.mode)) || (p.strokes === 0 && p.id !== s.turn)) continue;
      seen.add(p.id);
      let b = this.balls.get(p.id);
      if (!b) {
        const mesh = new THREE.Mesh(this.ballGeo, new THREE.MeshLambertMaterial({ emissive: '#444444' }));
        mesh.castShadow = true;
        this.balls.set(p.id, b = { mesh, pos: V() });
        this.scene.add(mesh);
      }
      // Oynayanın topu beyaz, bekleyenlerinki kendi renginde.
      b.mesh.material.color.set(p.id === s.turn ? '#ffffff' : p.color);
      if (!this.shot) b.mesh.visible = true;
      if (this.shot?.player !== p.id) b.pos.set(p.ball.x, this.ground(p.ball.x, p.ball.z) + BALL_RADIUS, p.ball.z);
    }
    for (const [id, b] of this.balls) if (!seen.has(id) && this.shot?.player !== id) { this.scene.remove(b.mesh); b.mesh.material.dispose(); this.balls.delete(id); }

    const cur = s.players.find((p) => p.id === s.turn);
    this.player = cur || null;
    if (s.phase === 'play' && cur && s.ctx) {
      this.golfer.set(cur, clubById(s.ctx.club));
      this.golfer.group.visible = true;
      this.origin = this.balls.get(cur.id).pos.clone();
      this.setAim(s.ctx.aim);
      if (prev?.phase !== 'play' || prev.turn !== s.turn) { this.pose.target = 0; this.golfer.swing(0); this.trail.visible = false; }
      if (!s.armed) this.pose.target = 0;
      this.tufts.scatter(this.course, this.ground, this.origin.x, this.origin.z);
    } else if (s.phase !== 'flight') {
      this.golfer.group.visible = false;
      this.trail.visible = false;
    }
    if (s.phase !== 'play') this.guides.visible = false;
  }

  setAim(a) {
    if (!this.origin || this.state.phase !== 'play') return;
    this.wake(600);
    this.aim = a;
    const c = this.state.ctx, d = dirOf(a), o = this.origin;
    this.golfer.group.position.set(o.x, this.ground(o.x, o.z), o.z);
    this.golfer.group.rotation.y = -a;

    const reach = Math.max(0.6, Math.min(c.reach, c.dist)), putt = c.club === 'pt';
    const first = putt ? 0.35 : 3, m = new THREE.Matrix4(), q = new THREE.Quaternion();
    this.dotAt = [];
    // Putt'ta eğim topu saptırır: noktalar hedef güçteki gerçek yolu gösterir.
    const line = putt ? simulateShot({ course: this.course, from: o, surface: 'green', club: clubById('pt'), power: c.mark, aim: a }).path : null;
    for (let i = 0; i < DOTS; i++) {
      const r = first + ((reach - first) * i) / DOTS;
      if (line) {
        const k = Math.floor(((i + 1) / DOTS) * (line.length / 3 - 1)) * 3;
        this.dotAt.push(V(line[k], 0, line[k + 2]));
      } else this.dotAt.push(V(o.x + d.x * r, 0, o.z + d.z * r));
      this.dotAt[i].y = this.ground(this.dotAt[i].x, this.dotAt[i].z) + 0.04;
    }
    const end = line ? this.dotAt[DOTS - 1] : V(o.x + d.x * reach, 0, o.z + d.z * reach);
    this.ring.position.set(end.x, 0, end.z);
    this.ring.position.y = this.ground(this.ring.position.x, this.ring.position.z) + 0.05;
    this.#sizeDots = () => {
      // Perspektifte hep görünür kalsın: boyut kameraya uzaklıkla artar.
      this.dotAt.forEach((p, i) => {
        const s = Math.max(0.014, p.distanceTo(this.camera.position) * 0.0026);
        this.dots.setMatrixAt(i, m.compose(p, q, V(s, s, s)));
      });
      this.dots.instanceMatrix.needsUpdate = true;
      const s = Math.max(putt ? 0.12 : 1.2, this.ring.position.distanceTo(this.camera.position) * 0.017);
      this.ring.scale.set(s, 1, s);
      this.pointer.visible = !putt;
      this.pointer.position.copy(this.ring.position);
      this.pointer.scale.setScalar(this.ring.position.distanceTo(this.camera.position) * 0.022);
      this.pointer.position.y += this.pointer.scale.y * (0.5 + Math.sin(this.time * 3) * 0.12);
    };
    this.guides.visible = true;
  }
  #sizeDots = () => {};

  setPose(a, w) {
    // Telefon elde dururken de küçük titreşimler gelir; yalnızca gerçek hareket tam hız ister.
    this.wake(Math.abs(a - this.pose.target) > 0.4 ? 500 : 0);
    this.pose.target = a;
    this.pose.face = w;
    if (this.introLeft > 0) this.introLeft = 0;
  }

  playShot(s) {
    if (!this.course || !this.balls.has(s.player)) return;
    this.wake(600);
    const pts = [];
    for (let i = 0; i < s.path.length; i += 3) pts.push(V(s.path[i], s.path[i + 1], s.path[i + 2]));
    // Yörünge analitik zemine göre; çizilen üçgenlerle aradaki farkı yere yakınken kapat.
    for (const p of pts) {
      const h = this.course.heightAt(p.x, p.z), gap = p.y - h;
      if (gap < 2 && !(s.result === 'water' && p === pts.at(-1))) p.y += (this.ground(p.x, p.z) - h) * (1 - Math.max(0, gap) / 2);
    }
    this.introLeft = 0;
    const from = this.golfer.theta;
    // Sopa hâlâ yukarıdaysa önce topa insin.
    const delay = from > 25 ? 0.13 : 0;
    this.shot = {
      ...s, pts, from, delay, putt: s.club === 'pt', ended: false, nextEvent: 0,
      start: performance.now() - (s.elapsed || 0) * 1000, dir: dirOf(s.aim),
    };
    while (s.events[this.shot.nextEvent]?.t < (s.elapsed || 0)) this.shot.nextEvent++;
    this.guides.visible = false;

    const flat = [], cols = [];
    pts.forEach((p, i) => { flat.push(p.x, p.y, p.z); const k = Math.min(1, 0.35 + (i / pts.length)); cols.push(k, k, k); });
    this.trail.geometry.dispose();
    this.trail.geometry = new LineGeometry();
    this.trail.geometry.setPositions(flat);
    this.trail.geometry.instanceCount = 0;
    this.trail.material.linewidth = s.club === 'pt' ? 3 : 4;
    this.trail.material.opacity = 0.85;
    this.trail.visible = true;
  }

  // --- Kare döngüsü ---

  frame() {
    const now = performance.now(), raw = (now - this.clock) / 1000, dt = Math.min(0.25, raw);
    this.clock = now;
    this.time += dt;
    if (!this.course) return;

    if (this.shot) this.#stepShot(now);
    else if (this.golfer.group.visible) {
      const k = 1 - Math.exp(-dt * 26);
      const breathe = this.state.armed ? 0 : Math.sin(this.time * 1.6) * 0.8;
      this.golfer.swing(this.golfer.theta + (this.pose.target + breathe - this.golfer.theta) * k, this.pose.face * Math.min(1, Math.abs(this.golfer.theta) / 30));
    }

    this.#moveCamera(dt);
    for (const b of this.balls.values()) {
      const r = Math.max(0.032, b.pos.distanceTo(this.camera.position) * 0.0052);
      b.mesh.scale.setScalar(r);
      b.mesh.position.set(b.pos.x, b.pos.y - BALL_RADIUS + r, b.pos.z);
    }
    if (this.guides.visible) this.#sizeDots();
    this.guides.position.y = this.introLeft > 0 ? -1e4 : 0; // Tanıtım uçuşunda gizli

    const focus = this.shot ? this.balls.get(this.shot.player).pos : this.origin || this.camLook;
    this.sun.target.position.set(Math.round(focus.x), this.ground(focus.x, focus.z), Math.round(focus.z));
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 110);
    this.sky.position.copy(this.camera.position);
    this.sky.material.uniforms.time.value = this.time;
    this.terrain.update(this.time);
    this.flag.update(this.time, this.camera);
    this.#shadows();
    this.renderer.render(this.scene, this.camera);
    this.#adapt(raw);
  }

  // Gölge haritası bütün ağaçları yeniden çizer. Hareket yokken seyrek yenilemek yeter.
  #shadows() {
    const { x, z } = this.sun.target.position, moved = x !== this.shadowX || z !== this.shadowZ;
    this.shadowAge = (this.shadowAge ?? 0) + 1;
    if (this.shadowAge < (this.target === this.fps.action ? 2 : moved ? 1 : 6)) return;
    this.shadowX = x;
    this.shadowZ = z;
    this.shadowAge = 0;
    this.renderer.shadowMap.needsUpdate = true;
  }

  // Hedeflenen kare hızı tutmuyorsa önce çözünürlük, sonra gölge, sonra yine çözünürlük düşer.
  #adapt(raw) {
    if (document.hidden || raw > 1) return;
    const late = raw * this.target;
    this.late = (this.late ?? 1) * 0.96 + Math.min(late, 5) * 0.04;
    if (this.late < 1.6 || this.time - (this.adapted ?? 1) < 3) return;
    this.adapted = this.time;
    this.late = 1;
    if (this.quality > 0.75 || (!this.sun.castShadow && this.quality > 0.4)) { this.quality *= 0.8; this.resize(); }
    else this.sun.castShadow = false;
  }

  #stepShot(now) {
    const s = this.shot, t = (now - s.start) / 1000, tb = t - s.delay;
    // Golfçü: iniş, temas, devam hareketi
    if (tb < 0) this.golfer.swing(s.from * (1 - (t / s.delay) ** 2));
    else {
      const end = s.putt ? -14 - s.power * 40 : -110 - s.power * 95, f = 1 - Math.exp(-tb * (s.putt ? 4 : 6.5));
      this.golfer.swing(end * f);
    }
    if (tb < 0) return;
    if (!s.hit) { s.hit = true; if (tb < 0.5) sound.play('hit', s.power, s.putt); }

    const u = Math.min(tb / s.step, s.pts.length - 1), i = Math.floor(u), b = this.balls.get(s.player);
    const p = s.pts[i], q = s.pts[Math.min(i + 1, s.pts.length - 1)];
    b.pos.lerpVectors(p, q, u - i);
    s.vel = q.clone().sub(p).divideScalar(s.step);
    this.trail.geometry.instanceCount = Math.min(i, s.pts.length - 1);

    while (s.nextEvent < s.events.length && s.events[s.nextEvent].t <= tb) {
      const e = s.events[s.nextEvent++];
      if (tb - e.t < 0.4) sound.play(e.type, e.v);
    }
    this.onLive({
      dist: Math.hypot(b.pos.x - s.pts[0].x, b.pos.z - s.pts[0].z),
      height: Math.max(0, b.pos.y - this.course.heightAt(b.pos.x, b.pos.z) - BALL_RADIUS), pos: b.pos,
    });
    if (tb >= s.duration && !s.ended) {
      s.ended = true;
      this.trail.material.opacity = 0.3;
      if (s.result === 'holed' || s.result === 'water') b.mesh.visible = false;
      this.onShotEnd(s);
    }
  }

  #moveCamera(dt) {
    const ph = this.state?.phase, want = V(), look = V();
    let ease = 3.2;

    if (this.introLeft > 0 && ph === 'play') {
      // Yeni delik tanıtımı: green'den tee'ye uçuş
      this.introLeft -= dt;
      const k = 1 - this.introLeft / INTRO, e = k * k * (3 - 2 * k);
      const p = this.path.getPointAt(Math.min(1, e * 0.94)), l = this.course.pin;
      want.copy(p).add(V(0, this.ground(p.x, p.z) + 13 - e * 8, 0));
      const back = V(p.x - l.x, 0, p.z - l.z).normalize();
      want.addScaledVector(back, 16 - e * 5);
      look.set(l.x, l.y + 1.5, l.z);
      ease = this.introLeft > INTRO - 0.1 ? 1e3 : 7;
    } else if (this.shot) {
      const s = this.shot, b = this.balls.get(s.player).pos, t = (this.clock - s.start) / 1000 - s.delay;
      const v = s.vel || V(), h = Math.hypot(v.x, v.z);
      if (h > 0.6) s.dir = V(v.x / h, 0, v.z / h).lerp(s.dir, 0.9).normalize();
      if (s.putt) {
        want.copy(b).addScaledVector(s.dir, -2.8).add(V(0, 1.7, 0));
        look.copy(b).addScaledVector(s.dir, 1.6);
        ease = 2.4;
      } else if (t < 0.55) {
        // Temas anında kamera sabit, bakış topu izler
        want.copy(this.camPos);
        look.copy(b);
        ease = 5;
      } else {
        const alt = b.y - this.ground(b.x, b.z);
        const slow = h < 9 ? 1 - h / 9 : 0;
        want.copy(b).addScaledVector(s.dir, -(12 - slow * 6)).add(V(0, 3.4 + Math.min(4, alt * 0.12) - slow * 0.9, 0));
        look.copy(b).addScaledVector(s.dir, 5 - slow * 3).add(V(0, -Math.min(4, alt * 0.1), 0));
        ease = 1.9 + Math.min(2.2, (t - 0.55) * 1.3);
      }
    } else if (ph === 'play' && this.origin && this.state.ctx) {
      const c = this.state.ctx, d = dirOf(this.aim), side = V(-d.z, 0, d.x), o = this.origin;
      const lefty = this.player?.hand === 'left' ? -1 : 1;
      if (c.club === 'pt') {
        const back = 2.7 + Math.min(2.4, c.dist * 0.14);
        want.copy(o).addScaledVector(d, -back).addScaledVector(side, 0.55 * lefty).add(V(0, 1.55 + c.dist * 0.045, 0));
        look.copy(o).addScaledVector(d, Math.min(6, c.dist * 0.6));
      } else {
        want.copy(o).addScaledVector(d, -5.9).addScaledVector(side, 0.45 * lefty).add(V(0, 2.35, 0));
        look.copy(o).addScaledVector(d, Math.min(40, c.dist)).add(V(0, 1.4, 0));
      }
    } else if (ph === 'holeEnd' || ph === 'gameEnd') {
      const a = this.time * 0.09, l = this.course.pin;
      want.set(l.x + Math.cos(a) * 19, l.y + 7, l.z + Math.sin(a) * 19);
      look.set(l.x, l.y + 1, l.z);
      ease = 1.4;
    } else {
      // Lobi: saha üzerinde ağır tur
      const k = 0.5 - 0.5 * Math.cos(this.time * 0.05), p = this.path.getPointAt(k * 0.8 + 0.1), a = this.time * 0.045;
      want.set(p.x + Math.sin(a) * 30, this.ground(p.x, p.z) + 17, p.z + 34 + Math.cos(a) * 12);
      look.set(p.x, this.ground(p.x, p.z) + 1, p.z - 12);
      ease = 1.2;
    }

    const min = this.ground(want.x, want.z) + (this.state?.ctx?.club === 'pt' ? 0.9 : 1.5);
    want.y = Math.max(want.y, min);
    // Çok uzaktaki yeni konuma süzülmek yerine kes.
    if (!this.shot && this.camPos.distanceTo(want) > 45) { this.camPos.copy(want); this.camLook.copy(look); }
    // Kamera yerine oturana kadar tam hız; lobi ve delik sonu turu sürekli ama yavaştır.
    this.moving = ph === 'play' && this.camPos.distanceTo(want) > 0.05;
    const k = 1 - Math.exp(-dt * ease);
    this.camPos.lerp(want, k);
    this.camLook.lerp(look, Math.min(1, k * 1.5));
    this.camPos.y = Math.max(this.camPos.y, this.ground(this.camPos.x, this.camPos.z) + 0.6);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
}
