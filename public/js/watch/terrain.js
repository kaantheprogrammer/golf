// Zemin, su ve gökyüzü. Zemin renkleri doku yerine shader'da, course.js'teki
// aynı uzaklık fonksiyonlarıyla hesaplanır: her mesafede keskin, fizikle birebir.
import * as THREE from 'three';
import { OUT_MARGIN, ISLAND } from '../../shared/course.js';

export const SUN = new THREE.Vector3(-0.52, 0.56, 0.38).normalize();
export const HAZE = new THREE.Color('#cfe3e6');

const f = (n) => { const s = String(+n.toFixed(5)); return /[.e]/.test(s) ? s : `${s}.`; };

const GLSL_COMMON = /* glsl */`
float wob(vec2 p, float s){ return sin(p.x*.21+p.y*.13+s)*.6 + sin(p.x*-.17+p.y*.29+s*1.7)*.4; }
float sdE(vec2 p, vec2 c, vec2 r, float a){
  float cs = cos(a), sn = sin(a); vec2 d = p - c; vec2 q = vec2(cs*d.x+sn*d.y, -sn*d.x+cs*d.y);
  float k0 = length(q/r), k1 = length(q/(r*r));
  return k1 < 1e-6 ? -min(r.x, r.y) : k0*(k0-1.)/k1;
}
float sdS(vec2 p, vec2 a, vec2 b, float wa, float wb){
  vec2 e = b - a; float h = clamp(dot(p-a, e)/dot(e, e), 0., 1.);
  return length(p-a-e*h) - mix(wa, wb, h);
}
float hash(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x); }
float noise(vec2 p){
  vec2 i = floor(p), u = fract(p); u = u*u*(3.-2.*u);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}`;

function sdfSource(hole) {
  const e = (o) => `sdE(p, vec2(${f(o.x)},${f(o.z)}), vec2(${f(o.rx)},${f(o.rz)}), ${f(o.rot)})`;
  const min = (list) => list.reduce((a, b) => `min(${a}, ${b})`);
  const segs = hole.line.slice(0, -1).map((a, i) => {
    const b = hole.line[i + 1];
    return `sdS(p, vec2(${f(a[0])},${f(a[1])}), vec2(${f(b[0])},${f(b[1])}), ${f(a[2])}, ${f(b[2])})`;
  });
  let water = hole.water.length ? `${min(hole.water.map(e))} + wob(p*.7, .4)*1.4` : '1e4';
  if (hole.island) water = `max(${water}, ${f(ISLAND)} - dGreen(p))`;
  return `
float dGreen(vec2 p){ return ${e(hole.green)} + wob(p, 1.3)*.9; }
float dFair(vec2 p){ return ${min(segs)} + wob(p*.5, 4.1)*2.2; }
float dBunk(vec2 p){ return ${min(hole.bunkers.map(e))} + wob(p*2.2, 2.2)*.5; }
float dWater(vec2 p){ return ${water}; }
float dTee(vec2 p){ vec2 q = abs(p) - vec2(4., 5.5); return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }`;
}

const SURFACE = /* glsl */`
{
  vec2 p = vGround.xz;
  float near = 1. - smoothstep(12., 70., distance(vGround, cameraPosition));
  float n1 = noise(p*.09), n2 = noise(p*.55), n3 = near > 0. ? noise(p*7.) * near : 0.;
  float aa = fwidth(p.x) + fwidth(p.y) + .05;
  #define IN(d) (1. - smoothstep(-aa, aa, d))

  vec3 rough = mix(vec3(.135,.255,.070), vec3(.215,.345,.095), n1*.7+n2*.3);
  rough *= .86 + n3*.36;
  vec3 c = rough;

  float df = dFair(p);
  float band = sin((p.x*.42+p.y)*.62);
  float stripe = smoothstep(-.12, .12, band);
  vec3 semi = mix(rough, vec3(.225,.42,.105), .6);
  c = mix(c, semi, IN(df - 2.4));
  vec3 fair = mix(vec3(.250,.465,.115), vec3(.315,.545,.150), stripe) * (.95 + n2*.07 + n3*.07);
  c = mix(c, fair, IN(df));

  float dt = dTee(p);
  c = mix(c, fair*.93, IN(dt - 1.6));
  c = mix(c, mix(vec3(.30,.53,.14), vec3(.35,.60,.17), step(0., sin(p.y*3.1))), IN(dt));

  float dg = dGreen(p);
  c = mix(c, vec3(.285,.51,.135)*(.95+n3*.08), IN(dg - 2.2));
  vec3 green = mix(vec3(.385,.640,.205), vec3(.435,.695,.240), smoothstep(-.2,.2,sin(p.x*2.6+p.y*1.1)));
  c = mix(c, green*(.97+n2*.05), IN(dg));

  float db = dBunk(p);
  if (db < .35 + aa) {
    vec3 sand = vec3(.82,.70,.46) * (.93 + noise(p*3.)*.05 + sin((p.x+noise(p)*2.)*9.)*.02*near);
    sand *= mix(.72, 1., smoothstep(0., -.9, db));
    c = mix(c, c*.72, IN(db - .35));
    c = mix(c, sand, IN(db));
  }

  float dw = dWater(p);
  c = mix(c, vec3(.36,.33,.17), IN(dw - .3)*.8);
  c = mix(c, vec3(.07,.14,.13), smoothstep(0., -4., dw));
  diffuseColor.rgb = c;
}`;

export function buildTerrain(course, coarse) {
  const group = new THREE.Group();
  const [bx0, bx1, bz0, bz1] = course.hole.bounds;
  const x0 = bx0 - OUT_MARGIN, x1 = bx1 + OUT_MARGIN, z0 = bz0 - OUT_MARGIN, z1 = bz1 + OUT_MARGIN;
  const step = coarse ? 2.6 : 1.8;
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const sx = (x1 - x0) / nx, sz = (z1 - z0) / nz;
  const H = new Float32Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) H[k * (nx + 1) + i] = course.heightAt(x0 + i * sx, z0 + k * sz);
  const at = (i, k) => H[Math.min(nz, Math.max(0, k)) * (nx + 1) + Math.min(nx, Math.max(0, i))];

  // Çizilen üçgenlerin gerçek yüksekliği: top, bayrak vb. zemine tam otursun.
  const heightOnMesh = (x, z) => {
    const u = (x - x0) / sx, v = (z - z0) / sz;
    if (u < 0 || v < 0 || u >= nx || v >= nz) return course.heightAt(x, z);
    const i = Math.floor(u), k = Math.floor(v), fx = u - i, fz = v - k;
    const a = at(i, k), b = at(i + 1, k), c = at(i, k + 1), d = at(i + 1, k + 1);
    return fx + fz <= 1 ? a + fx * (b - a) + fz * (c - a) : d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
  };

  const pos = new Float32Array(H.length * 3), nor = new Float32Array(H.length * 3);
  const n = new THREE.Vector3();
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const o = (k * (nx + 1) + i) * 3;
    pos[o] = x0 + i * sx; pos[o + 1] = at(i, k); pos[o + 2] = z0 + k * sz;
    n.set((at(i - 1, k) - at(i + 1, k)) / (2 * sx), 1, (at(i, k - 1) - at(i, k + 1)) / (2 * sz)).normalize();
    nor[o] = n.x; nor[o + 1] = n.y; nor[o + 2] = n.z;
  }
  const idx = new Uint32Array(nx * nz * 6);
  let q = 0;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const a = k * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.set([a, c, b, b, c, d], q);
    q += 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));

  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGround;\n${GLSL_COMMON}\n${sdfSource(course.hole)}`)
      .replace('#include <color_fragment>', SURFACE);
  };
  mat.customProgramCacheKey = () => `terrain-${course.index}`;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  group.add(mesh);

  group.add(farHills(course, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2));
  const water = course.hole.water.map((w) => buildWater(w));
  for (const w of water) group.add(w);

  return { group, heightOnMesh, update: (t) => { for (const w of water) w.material.uniforms.time.value = t; } };
}

// Oynanan alanın dışında ufka kadar uzanan tepeler.
function farHills(course, cx, cz, hx, hz) {
  const rings = 26, spokes = 72, pos = [], col = [], idx = [];
  const c1 = new THREE.Color('#4d7a37'), c2 = new THREE.Color('#5f8f68'), c = new THREE.Color();
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= spokes; s++) {
    const a = (s / spokes) * Math.PI * 2, k = r / rings;
    // Kenar dikdörtgene, dışarısı daireye yakınsar.
    const ca = Math.cos(a), sa = Math.sin(a);
    const edge = Math.min(hx / Math.max(1e-6, Math.abs(ca)), hz / Math.max(1e-6, Math.abs(sa)));
    const rad = edge * 0.985 + (1500 - edge) * k * k;
    const x = cx + ca * rad, z = cz + sa * rad, out = rad - edge;
    const hill = (Math.sin(a * 5 + 1.3) * 0.5 + Math.sin(a * 11 + out * 0.004) * 0.3 + 0.75) * Math.min(1, Math.max(0, out) / 700) * 105;
    pos.push(x, course.heightAt(x, z) - 0.6 + hill, z);
    c.copy(c1).lerp(c2, Math.min(1, out / 600)).multiplyScalar(0.9 + Math.sin(a * 37 + out * 0.05) * 0.08);
    col.push(c.r, c.g, c.b);
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < spokes; s++) {
    const a = r * (spokes + 1) + s, b = a + 1, d = a + spokes + 1, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

function buildWater(w) {
  const geo = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, sun: { value: SUN }, haze: { value: HAZE } },
    transparent: true,
    vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`
      uniform float time; uniform vec3 sun, haze; varying vec3 vP;
      ${GLSL_COMMON}
      float h(vec2 p){ return noise(p*.9+time*vec2(.35,.2)) + noise(p*2.3-time*vec2(.25,.5))*.5 + noise(p*5.+time*.6)*.2; }
      void main(){
        vec3 toCam = cameraPosition - vP; float dist = length(toCam); vec3 v = toCam/dist;
        float k = .34 / (1. + dist*.012), e = .12;
        float a = h(vP.xz), bx = h(vP.xz+vec2(e,0)), bz = h(vP.xz+vec2(0,e));
        vec3 n = normalize(vec3((a-bx)/e*k, 1., (a-bz)/e*k));
        float fr = .04 + .96*pow(1.-max(dot(n,v),0.), 5.);
        vec3 deep = vec3(.030,.135,.150), sky = mix(vec3(.62,.80,.86), vec3(.24,.50,.72), clamp(reflect(-v,n).y*1.6,0.,1.));
        vec3 c = mix(deep, sky, clamp(fr*1.1+.10,0.,1.));
        c += vec3(1.,.93,.75) * pow(max(dot(reflect(-v,n), sun),0.), 160.) * 1.6;
        c = mix(c, haze, 1.-exp(-pow(dist*.00105,2.)));
        gl_FragColor = vec4(c, .95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(w.x, w.level, w.z);
  m.scale.set(w.rx + 3, 1, w.rz + 3);
  m.rotation.y = -w.rot;
  return m;
}

export function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN }, time: { value: 0 }, haze: { value: HAZE } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`
      uniform vec3 sun, haze; uniform float time; varying vec3 vD;
      ${GLSL_COMMON}
      void main(){
        vec3 d = normalize(vD); float h = max(d.y, 0.);
        vec3 c = mix(haze, vec3(.36,.63,.82), smoothstep(0., .22, h));
        c = mix(c, vec3(.13,.36,.66), smoothstep(.18, .9, h));
        float s = max(dot(d, sun), 0.);
        c += vec3(1.,.86,.6) * (pow(s, 7.)*.16 + pow(s, 900.)*2.);
        vec2 q = d.xz / (h + .16) * 1.25 + time*.004;
        float n = noise(q)*.5 + noise(q*2.1+7.)*.27 + noise(q*4.3+3.)*.15 + noise(q*9.)*.08;
        float cl = smoothstep(.53, .78, n) * smoothstep(.02, .16, h);
        c = mix(c, mix(vec3(.80,.86,.90), vec3(1.,.985,.95), smoothstep(.55,.85,n)), cl*.85);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 10; // Zemin ve ağaçlardan sonra: arkada kalan gökyüzü boşuna hesaplanmaz
  m.frustumCulled = false;
  return m;
}
