(function () {
'use strict';
const canvas = document.getElementById('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { document.getElementById('fallback').style.display = 'flex'; return; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6fd0ff);
scene.fog = new THREE.Fog(0xbfeaff, 90, 230);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 600);

scene.add(new THREE.HemisphereLight(0xffffff, 0x7fcf8a, 1.05));
const sun = new THREE.DirectionalLight(0xfff4d6, 1.6);
sun.position.set(40, 70, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 200 });
sun.shadow.bias = -0.0015;
scene.add(sun); scene.add(sun.target);

// ---------- utils ----------
let seed = 20261222;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const rr = (a, b) => a + (b - a) * rnd();
const M = (color, opts) => new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}));
function mesh(geo, mat, x, y, z, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = true; m.receiveShadow = true;
  (parent || scene).add(m);
  return m;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- islands ----------
const islands = [
  { name: 'main', x: 0, z: 0, r: 31, h: 4.2, kind: 'grass' },
  { name: 'treasure', x: 82, z: 14, r: 16, h: 3.4, kind: 'grass' },
  { name: 'volcano', x: -58, z: 64, r: 15, h: 3.0, kind: 'rock' },
  { name: 'coconut', x: -50, z: -66, r: 17, h: 2.8, kind: 'grass' },
];
function islandProfile(isl, d) {
  const t = d / isl.r;
  if (t >= 1.18) return -2.4;
  if (isl.kind === 'rock') {
    // volcano: cone with crater
    let h = isl.h * 2.2 * (1 - smooth(0.15, 1.0, t)) + 0.6 * (1 - t);
    const crater = 2.2 * (1 - smooth(0.0, 0.22, t));
    h -= crater;
    if (t > 0.85) h = lerp(h, -2.4, smooth(0.85, 1.18, t));
    return h;
  }
  const hill = isl.h * Math.pow(Math.max(0, 1 - t * t), 1.4);
  let h = hill + 0.35;
  if (t > 0.72) h = lerp(h, -0.15, smooth(0.72, 0.98, t));
  if (t > 0.98) h = lerp(-0.15, -2.4, smooth(0.98, 1.18, t));
  return h;
}
function terrainHeight(x, z) {
  let h = -2.4;
  for (const isl of islands) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    let ih = islandProfile(isl, d);
    if (isl.name === 'main' && ih > 0.3) ih += 0.35 * Math.sin(x * 0.21) * Math.cos(z * 0.17) * (1 - d / isl.r);
    h = Math.max(h, ih);
  }
  return h;
}
const WATER = 0.0;

// terrain mesh
(function buildTerrain() {
  const size = 260, seg = 150;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(0xffe3a1), cSandWet = new THREE.Color(0xf2cf86), cGrass = new THREE.Color(0x6fd64a), cGrass2 = new THREE.Color(0x4fbf3a);
  const cRock = new THREE.Color(0x6b5a55), cRockTop = new THREE.Color(0x4a3a38), cLava = new THREE.Color(0xff5a1f), cSea = new THREE.Color(0xe9d79a);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    // which island
    let vol = false, vd = 9;
    for (const isl of islands) if (isl.kind === 'rock') { vd = Math.hypot(x - isl.x, z - isl.z) / isl.r; if (vd < 1.2) vol = true; }
    if (h < -1.2) c.copy(cSea).lerp(new THREE.Color(0x9fd8c0), smooth(-1.2, -2.4, h));
    else if (vol) {
      c.copy(cRock).lerp(cRockTop, smooth(1.5, 5.5, h));
      if (vd < 0.2 && h < 5.2) c.copy(cLava);
      if (h < 0.6) c.lerp(cSand, smooth(0.6, -0.2, h));
    } else if (h < 0.55) c.copy(h < 0.05 ? cSandWet : cSand);
    else { c.copy(cGrass).lerp(cGrass2, 0.5 + 0.5 * Math.sin(x * 0.3 + z * 0.2)); c.lerp(cSand, 1 - smooth(0.55, 1.0, h)); }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.receiveShadow = true;
  scene.add(m);
})();

// ---------- ocean ----------
const waterUniforms = { uTime: { value: 0 } };
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 600, 90, 90),
  new THREE.ShaderMaterial({
    uniforms: waterUniforms, transparent: true,
    vertexShader: `
      uniform float uTime; varying float vW; varying vec3 vP;
      void main(){ vec3 p = position; float w = sin(p.x*0.18 + uTime*1.1)*0.16 + cos(p.y*0.23 + uTime*0.8)*0.13 + sin((p.x+p.y)*0.07 + uTime*0.5)*0.1;
        p.z += w; vW = w; vec4 wp = modelMatrix * vec4(p,1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime; varying float vW; varying vec3 vP;
      void main(){
        vec3 shallow = vec3(0.30, 0.90, 0.88); vec3 deep = vec3(0.05, 0.50, 0.82);
        float d = length(vP.xz) ;
        vec3 col = mix(shallow, deep, smoothstep(20.0, 120.0, d));
        float spark = sin(vP.x*1.7 + uTime*2.0) * sin(vP.z*1.9 - uTime*1.6);
        col += vec3(0.35) * smoothstep(0.86, 1.0, spark) ;
        col += vec3(0.12) * smoothstep(0.15, 0.35, vW);
        gl_FragColor = vec4(col, 0.86);
      }`,
  })
);
water.rotation.x = -Math.PI / 2;
water.position.y = WATER;
scene.add(water);

// foam rings around islands
const foams = [];
for (const isl of islands) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(isl.r * 0.93, isl.r * 1.08, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(isl.x, 0.06, isl.z);
  scene.add(ring); foams.push(ring);
}

// sun & clouds
const sunBall = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 16), new THREE.MeshBasicMaterial({ color: 0xfff27a }));
sunBall.position.set(70, 80, -140); scene.add(sunBall);
const clouds = [];
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333 });
for (let i = 0; i < 12; i++) {
  const g = new THREE.Group();
  const n = 3 + Math.floor(rnd() * 3);
  for (let j = 0; j < n; j++) {
    const s = mesh(new THREE.SphereGeometry(rr(3, 5.5), 10, 8), cloudMat, j * 4 - n * 2, rr(-0.5, 0.8), rr(-1.5, 1.5), g);
    s.castShadow = false; s.scale.y = 0.65;
  }
  g.position.set(rr(-160, 160), rr(34, 55), rr(-160, 160));
  scene.add(g); clouds.push(g);
}

// ---------- colliders ----------
const colliders = []; // {x,z,r}
function addCollider(x, z, r) { const c = { x, z, r, on: true }; colliders.push(c); return c; }

// ---------- palms, rocks, bushes ----------
const nodes = []; // collectible nodes
const trunkMat = M(0xa8703a), trunkMat2 = M(0x8c5a2b), leafMats = [M(0x2fbf4a), M(0x3fd15a), M(0x27a83f)], cocoMat = M(0x6b3f1e);

function makePalm(x, z, scale, drops) {
  const g = new THREE.Group();
  const y = terrainHeight(x, z);
  g.position.set(x, y, z);
  g.scale.setScalar(scale || 1);
  const lean = rr(-0.12, 0.12), leanZ = rr(-0.12, 0.12);
  let px = 0, pz = 0, py = 0;
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const seg = mesh(new THREE.CylinderGeometry(0.26 - i * 0.02, 0.32 - i * 0.02, 0.85, 7), i % 2 ? trunkMat : trunkMat2, px, py + 0.42, pz, g);
    seg.rotation.z = -lean * (i + 1) * 0.6; seg.rotation.x = leanZ * (i + 1) * 0.6;
    px += lean * 0.5 * (i + 1) * 0.5; pz += -leanZ * 0.5 * (i + 1) * 0.5; py += 0.82;
  }
  const top = new THREE.Group(); top.position.set(px, py, pz); g.add(top);
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0); frondShape.quadraticCurveTo(0.55, 0.9, 0.42, 2.0); frondShape.quadraticCurveTo(0.25, 3.0, 0, 3.8);
  frondShape.quadraticCurveTo(-0.25, 3.0, -0.42, 2.0); frondShape.quadraticCurveTo(-0.55, 0.9, 0, 0);
  const frondGeo = new THREE.ShapeGeometry(frondShape, 6);
  // droop the tip
  { const p = frondGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.12 * y * y); } frondGeo.computeVertexNormals(); }
  const leaves = 8;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + rr(-0.15, 0.15);
    const piv = new THREE.Group(); piv.rotation.y = a; top.add(piv);
    const leaf = new THREE.Mesh(frondGeo, leafMats[i % 3]); leaf.castShadow = true;
    leaf.rotation.x = -Math.PI / 2 + rr(0.25, 0.5) + (i % 2) * 0.15; // tilt up a bit from horizontal, drooping tip
    leaf.scale.setScalar(rr(0.9, 1.15));
    piv.add(leaf);
  }
  // a second tier of shorter fronds
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const piv = new THREE.Group(); piv.rotation.y = a; top.add(piv);
    const leaf = new THREE.Mesh(frondGeo, leafMats[(i + 1) % 3]); leaf.castShadow = true;
    leaf.rotation.x = -Math.PI / 2 + 0.8; leaf.scale.setScalar(0.7);
    piv.add(leaf);
  }
  const cocos = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    cocos.push(mesh(new THREE.SphereGeometry(0.26, 8, 6), cocoMat, Math.cos(a) * 0.45, -0.45, Math.sin(a) * 0.45, top));
  }
  scene.add(g);
  addCollider(x, z, 0.55 * (scale || 1));
  const node = { type: 'palm', x, z, group: g, top, cocos, drops: drops || ['wood', 'wood', 'coconut'], ready: true, timer: 0, radius: 3.4 };
  nodes.push(node);
  return node;
}

const rockMats = [M(0x9aa3ad), M(0x8b8f99), M(0xa8a29a)];
function makeRock(x, z, s) {
  const y = terrainHeight(x, z);
  const m = mesh(new THREE.DodecahedronGeometry(s, 0), rockMats[Math.floor(rnd() * 3)], x, y + s * 0.45, z);
  m.rotation.set(rr(0, 3), rr(0, 3), rr(0, 3)); m.scale.y = rr(0.6, 0.85);
  addCollider(x, z, s * 0.85);
  nodes.push({ type: 'rock', x, z, mesh: m, ready: true, timer: 0, radius: s + 2.2, drops: ['stone', 'stone'] });
  return m;
}
function makeBush(x, z) {
  const y = terrainHeight(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  mesh(new THREE.SphereGeometry(0.9, 9, 7), M(0x35b83f), 0, 0.7, 0, g).scale.set(1.2, 0.85, 1.1);
  mesh(new THREE.SphereGeometry(0.65, 8, 6), M(0x45cc4c), 0.7, 0.55, 0.3, g);
  const berries = [];
  for (let i = 0; i < 6; i++) berries.push(mesh(new THREE.SphereGeometry(0.13, 6, 5), M(0xff3b6b, { emissive: 0x550011 }), rr(-0.8, 0.9), rr(0.5, 1.2), rr(-0.6, 0.8), g));
  nodes.push({ type: 'berry', x, z, group: g, berries, ready: true, timer: 0, radius: 2.8, drops: ['coconut'] });
}

// shells & decoration
function makeShell(x, z, color) {
  const y = terrainHeight(x, z);
  const s = mesh(new THREE.SphereGeometry(0.28, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), M(color), x, y + 0.02, z);
  s.scale.set(1, 0.45, 0.85); s.rotation.y = rr(0, 6);
}
function makeFlower(x, z, color) {
  const y = terrainHeight(x, z);
  mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 4), M(0x2f9e3a), x, y + 0.25, z).castShadow = false;
  mesh(new THREE.SphereGeometry(0.18, 6, 5), M(color), x, y + 0.55, z).castShadow = false;
}

// chests
const chests = [];
function makeChest(x, z, big) {
  const y = terrainHeight(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rr(-0.5, 0.5); scene.add(g);
  const s = big ? 1.25 : 1;
  g.scale.setScalar(s);
  const woodM = M(0xb5712f), goldM = M(0xffd23f, { emissive: 0x6b4a00 });
  mesh(new THREE.BoxGeometry(1.6, 0.9, 1.1), woodM, 0, 0.45, 0, g);
  const lid = new THREE.Group(); lid.position.set(0, 0.9, -0.55); g.add(lid);
  const lidMesh = mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.6, 12, 1, false, 0, Math.PI), woodM, 0, 0, 0.55, lid);
  lidMesh.rotation.z = Math.PI / 2; lidMesh.rotation.y = Math.PI / 2;
  mesh(new THREE.BoxGeometry(1.66, 0.14, 1.16), goldM, 0, 0.5, 0, g);
  mesh(new THREE.BoxGeometry(0.26, 0.32, 0.08), goldM, 0, 0.85, 0.57, g);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.18 }));
  glow.position.y = 0.8; g.add(glow);
  const col = addCollider(x, z, 1.0 * s);
  const chest = { type: 'chest', x, z, group: g, lid, glow, open: false, radius: 3.2, col };
  chests.push(chest);
  return chest;
}

// crashed rowboat
(function makeBoat() {
  const x = -14, z = 24.5;
  const y = terrainHeight(x, z);
  const g = new THREE.Group(); g.position.set(x, y + 0.25, z); g.rotation.set(0.12, 0.7, 0.35); scene.add(g);
  const bm = M(0xb5651d), bm2 = M(0x8a4b12);
  mesh(new THREE.BoxGeometry(4.2, 0.25, 1.6), bm2, 0, 0, 0, g);
  mesh(new THREE.BoxGeometry(4.4, 0.8, 0.18), bm, 0, 0.4, 0.8, g);
  mesh(new THREE.BoxGeometry(4.4, 0.8, 0.18), bm, 0, 0.4, -0.8, g);
  const bow = mesh(new THREE.ConeGeometry(0.9, 1.2, 4), bm, 2.5, 0.35, 0, g); bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4;
  mesh(new THREE.BoxGeometry(0.2, 0.8, 1.7), bm, -2.15, 0.4, 0, g);
  mesh(new THREE.BoxGeometry(0.5, 0.12, 1.6), bm2, 0.3, 0.7, 0, g);
  const oar = mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 6), M(0xd2a066), 1.2, 0.1, 2.2, g); oar.rotation.x = Math.PI / 2; oar.rotation.z = 0.6;
  addCollider(x, z, 2.2);
})();

// populate main island
const palmSpots = [[-20, -8], [-24, 4], [-18, 14], [-10, -22], [4, -25], [16, -20], [23, -8], [22, 8], [14, 20], [-4, 24], [-26, 12], [-8, 6], [-2, -12], [12, -4], [-14, -16], [18, 15], [-22, -2]];
palmSpots.forEach((p, i) => makePalm(p[0] + rr(-1, 1), p[1] + rr(-1, 1), rr(0.9, 1.2)));
[[-6, -4, 1.3], [10, 2, 1.0], [-12, 10, 1.1], [3, 16, 0.9], [17, -14, 1.2], [-16, -3, 0.8], [6, -16, 1.0], [-3, 12, 1.1], [20, 1, 0.9]].forEach(p => makeRock(p[0], p[1], p[2]));
[[-10, -10], [6, 12], [15, 4], [-18, 8], [2, -6], [11, -10], [-5, 18], [-14, 17]].forEach(p => makeBush(p[0], p[1]));
for (let i = 0; i < 26; i++) { const a = rr(0, Math.PI * 2), d = rr(22, 29); makeShell(Math.cos(a) * d, Math.sin(a) * d, [0xfff0f5, 0xffc0cb, 0xfff7d6, 0xe0c3fc][i % 4]); }
for (let i = 0; i < 30; i++) { const a = rr(0, Math.PI * 2), d = rr(6, 21); makeFlower(Math.cos(a) * d, Math.sin(a) * d, [0xff5fa2, 0xffe14d, 0xffffff, 0xb388ff, 0xff7b3a][i % 5]); }
makeChest(-21, -12, false);
makeChest(9, -21, false);
makeChest(-9, 19, false);

// mini-islands
// Treasure Island (east)
for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; makePalm(82 + Math.cos(a) * 10, 14 + Math.sin(a) * 10, rr(0.9, 1.15)); }
makeChest(82, 14, true);
makeChest(87, 9, false);
makeRock(76, 19, 1.0); makeRock(88, 18, 0.8);
for (let i = 0; i < 8; i++) { const a = rr(0, 6.28); makeFlower(82 + Math.cos(a) * 6, 14 + Math.sin(a) * 6, 0xffd700); }
// sign on treasure island
// Volcano Rock Island (north-west)
for (let i = 0; i < 7; i++) {
  const a = i * 0.9; const d = rr(8, 12.5);
  const x = -58 + Math.cos(a) * d, z = 64 + Math.sin(a) * d;
  const cr = mesh(new THREE.OctahedronGeometry(rr(0.6, 1.0), 0), new THREE.MeshLambertMaterial({ color: [0x9d4edd, 0x00e5ff, 0xff4fd8][i % 3], emissive: [0x4a148c, 0x006b7a, 0x7a1266][i % 3] }), x, terrainHeight(x, z) + 0.6, z);
  cr.scale.y = 1.8;
  nodes.push({ type: 'crystal', x, z, mesh: cr, ready: true, timer: 0, radius: 2.8, drops: ['treasure'] });
}
makeRock(-50, 58, 1.2); makeRock(-66, 70, 1.0);
makeChest(-52, 70, false);
// lava glow light
const lavaLight = new THREE.PointLight(0xff5a1f, 2.2, 30); lavaLight.position.set(-58, terrainHeight(-58, 64) + 2, 64); scene.add(lavaLight);
// Coconut Cove (south-west)
for (let i = 0; i < 9; i++) { const a = i * 0.7; const d = rr(4, 12); makePalm(-50 + Math.cos(a) * d, -66 + Math.sin(a) * d, rr(1.0, 1.3), ['coconut', 'coconut', 'wood']); }
makeBush(-46, -62); makeBush(-55, -70);
makeChest(-44, -71, false);
makeRock(-56, -60, 0.9);

// island name signs
function makeSign(x, z, text, sub, color) {
  const y = terrainHeight(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 6), M(0x8a5a2b), 0, 1.1, 0, g);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = color; ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 12; ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 60px "Noto Sans Thai", Arial'; ctx.fillText(text, 256, 58);
  ctx.font = 'bold 40px Arial'; ctx.fillText(sub, 256, 118);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.15, 0.15), [M(0x8a5a2b), M(0x8a5a2b), M(0x8a5a2b), M(0x8a5a2b), new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex })]);
  board.position.y = 2.3; g.add(board);
  g.lookAt(0, y, 0);
  return g;
}
// place signs on the side of each mini island facing main island
function shorePoint(isl) { const dx = -isl.x, dz = -isl.z, l = Math.hypot(dx, dz); return [isl.x + dx / l * isl.r * 0.8, isl.z + dz / l * isl.r * 0.8]; }
{ const [x, z] = shorePoint(islands[1]); makeSign(x, z, 'เกาะสมบัติ', 'TREASURE ISLAND', '#f59f00'); }
{ const [x, z] = shorePoint(islands[2]); makeSign(x, z, 'เกาะภูเขาไฟ', 'VOLCANO ROCK', '#c92a2a'); }
{ const [x, z] = shorePoint(islands[3]); makeSign(x, z, 'อ่าวมะพร้าว', 'COCONUT COVE', '#2b8a3e'); }

// ---------- campfire spot marker (stone ring) ----------
const CAMP = { x: 0, z: 2 };
(function stoneRing() {
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    const x = CAMP.x + Math.cos(a) * 1.4, z = CAMP.z + Math.sin(a) * 1.4;
    mesh(new THREE.DodecahedronGeometry(0.32, 0), rockMats[i % 3], x, terrainHeight(x, z) + 0.15, z);
  }
})();

// dock on east shore
const DOCK = { x0: 25, x1: 37, z: 0, top: 0.75 };
(function dock() {
  const pm = M(0xb07a45), pm2 = M(0x8a5a2b);
  for (let x = DOCK.x0; x <= DOCK.x1; x += 1.2) mesh(new THREE.BoxGeometry(1.1, 0.18, 3.2), (Math.round(x) % 2) ? pm : pm2, x, DOCK.top - 0.09, DOCK.z);
  for (const x of [DOCK.x0, 31, DOCK.x1]) for (const dz of [-1.5, 1.5]) mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 6), pm2, x, DOCK.top - 1.3, DOCK.z + dz);
})();
function onDock(x, z) { return x >= DOCK.x0 - 0.6 && x <= DOCK.x1 + 0.6 && Math.abs(z - DOCK.z) < 1.6; }
function nearDock(x, z) { return x >= DOCK.x0 - 0.6 && x <= DOCK.x1 + 2.0 && Math.abs(z - DOCK.z) < 4.2; }

// ---------- buildings (built later) ----------
const built = { campfire: false, hut: false, raft: false, tower: false };
const flames = [];
function makeFlame(parent, x, y, z, scale) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(scale || 1); parent.add(g);
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 8), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.9 }));
  outer.position.y = 0.75; g.add(outer);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.0, 8), new THREE.MeshBasicMaterial({ color: 0xffe45c }));
  inner.position.y = 0.5; g.add(inner);
  const light = new THREE.PointLight(0xffa040, 2.0, 18); light.position.y = 1.2; g.add(light);
  const f = { g, outer, inner, light, t: rr(0, 10) };
  flames.push(f);
  return f;
}
let campfireGroup = null;
function buildCampfire() {
  const g = new THREE.Group(); const y = terrainHeight(CAMP.x, CAMP.z); g.position.set(CAMP.x, y, CAMP.z); scene.add(g);
  for (let i = 0; i < 4; i++) { const log = mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 6), M(0x7a4a22), 0, 0.18 + i * 0.08, 0, g); log.rotation.z = Math.PI / 2; log.rotation.y = i * 0.8; }
  makeFlame(g, 0, 0.3, 0, 1.0);
  campfireGroup = g;
}
const HUT = { x: -9, z: -6 };
function buildHut() {
  const g = new THREE.Group(); const y = terrainHeight(HUT.x, HUT.z); g.position.set(HUT.x, y, HUT.z); scene.add(g);
  // face toward camp
  g.rotation.y = Math.atan2(CAMP.x - HUT.x, CAMP.z - HUT.z);
  const wall = M(0xd9a05b), wall2 = M(0xc48a45), roof = M(0xe8c468), roof2 = M(0xd4ad4a);
  const W = 5, D = 4.4, H = 3;
  mesh(new THREE.BoxGeometry(W + 0.6, 0.25, D + 0.6), M(0xb98a55), 0, 0.12, 0, g);
  // back wall & side walls; front has a door opening
  const back = mesh(new THREE.BoxGeometry(W, H, 0.25), wall, 0, H / 2, -D / 2, g);
  mesh(new THREE.BoxGeometry(0.25, H, D), wall2, -W / 2, H / 2, 0, g);
  mesh(new THREE.BoxGeometry(0.25, H, D), wall2, W / 2, H / 2, 0, g);
  const doorW = 1.8;
  mesh(new THREE.BoxGeometry((W - doorW) / 2, H, 0.25), wall, -(doorW / 2 + (W - doorW) / 4), H / 2, D / 2, g);
  mesh(new THREE.BoxGeometry((W - doorW) / 2, H, 0.25), wall, (doorW / 2 + (W - doorW) / 4), H / 2, D / 2, g);
  mesh(new THREE.BoxGeometry(doorW, H - 2.3, 0.25), wall, 0, H - (H - 2.3) / 2, D / 2, g);
  // window
  mesh(new THREE.BoxGeometry(0.28, 1.0, 1.1), M(0x7fdcff), -W / 2, 1.8, 0, g);
  // plank lines
  for (let i = 1; i < 5; i++) mesh(new THREE.BoxGeometry(W + 0.02, 0.05, 0.28), M(0x9c6a30), 0, i * 0.6, -D / 2, g);
  // roof: triangular prism via rotated boxes + thatch
  const r1 = mesh(new THREE.BoxGeometry(W + 1.2, 0.25, 3.6), roof, 0, H + 1.0, -1.45, g); r1.rotation.x = -0.62;
  const r2 = mesh(new THREE.BoxGeometry(W + 1.2, 0.25, 3.6), roof2, 0, H + 1.0, 1.45, g); r2.rotation.x = 0.62;
  const gableShape = new THREE.Shape(); gableShape.moveTo(-W / 2, 0); gableShape.lineTo(W / 2, 0); gableShape.lineTo(0, 1.9); gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.2, bevelEnabled: false });
  mesh(gableGeo, wall, 0, H, -D / 2 - 0.1, g); mesh(gableGeo, wall, 0, H, D / 2 - 0.1, g);
  // stilts? no. little flag
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 5), M(0x8a5a2b), 0, H + 2.6, 0, g);
  const flag = mesh(new THREE.BoxGeometry(0.9, 0.5, 0.05), M(0xff4d6d), 0.45, H + 3.1, 0, g);
  // colliders (approx, axis aligned since hut may be rotated -> use circles along walls)
  const rot = g.rotation.y;
  const toWorld = (lx, lz) => [HUT.x + lx * Math.cos(rot) + lz * Math.sin(rot), HUT.z - lx * Math.sin(rot) + lz * Math.cos(rot)];
  for (let lx = -W / 2; lx <= W / 2; lx += 0.8) { let [x, z] = toWorld(lx, -D / 2); addCollider(x, z, 0.5); }
  for (let lz = -D / 2; lz <= D / 2; lz += 0.8) { let [x, z] = toWorld(-W / 2, lz); addCollider(x, z, 0.5); let p = toWorld(W / 2, lz); addCollider(p[0], p[1], 0.5); }
  for (let lx = -W / 2; lx <= W / 2; lx += 0.8) { if (Math.abs(lx) < doorW / 2 + 0.2) continue; let [x, z] = toWorld(lx, D / 2); addCollider(x, z, 0.5); }
}
let towerGroup = null;
const TOWER = { x: 8, z: -8 };
const TWR = { H: 11, half: 3.3, baseY: 0, deckY: 0, ladderX: 8, ladderZ: -8 + 3.3 + 0.42, built: false };
const climb = { active: false, dir: 1, t: 0, dur: 2.6, fromY: 0 };
function buildTower() {
  const g = new THREE.Group(); const y = terrainHeight(TOWER.x, TOWER.z); g.position.set(TOWER.x, y, TOWER.z); scene.add(g);
  TWR.baseY = y; TWR.deckY = y + TWR.H + 0.15; TWR.ladderX = TOWER.x; TWR.ladderZ = TOWER.z + TWR.half + 0.42; TWR.built = true;
  const wm = M(0xa56a36), wm2 = M(0x8a5528);
  const H = TWR.H, base = 3.0, topS = 2.6;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = mesh(new THREE.CylinderGeometry(0.2, 0.28, H, 6), wm, sx * (base + topS) / 4, H / 2, sz * (base + topS) / 4, g);
    leg.rotation.z = -sx * 0.018; leg.rotation.x = sz * 0.018;
  }
  for (let i = 1; i <= 4; i++) {
    const yy = i * H / 5; const s2 = lerp(base, topS, yy / H) / 2 + 0.2;
    for (const [ax, az, rx] of [[0, s2, 0], [0, -s2, 0], [s2, 0, 1], [-s2, 0, 1]]) {
      mesh(new THREE.BoxGeometry(rx ? 0.14 : s2 * 2, 0.14, rx ? s2 * 2 : 0.14), wm2, ax, yy, az, g);
    }
    const br = mesh(new THREE.BoxGeometry(0.1, s2 * 2.6, 0.1), wm2, 0, yy - H / 10, -s2, g); br.rotation.z = 0.7;
    const br2 = mesh(new THREE.BoxGeometry(0.1, s2 * 2.6, 0.1), wm2, s2, yy - H / 10, 0, g); br2.rotation.x = 0.7;
  }
  // BIG bright ladder on the front (+z) side, ground -> deck
  const ladZ = TWR.half + 0.42;
  const railM = M(0xffc21a, { emissive: 0x5a3a00 }), rungM = M(0xffe066, { emissive: 0x4a3800 });
  const ladTop = TWR.H + 1.3;
  for (const sx of [-0.62, 0.62]) {
    mesh(new THREE.BoxGeometry(0.2, ladTop, 0.2), railM, sx, ladTop / 2, ladZ, g);
    mesh(new THREE.SphereGeometry(0.2, 8, 6), M(0xff4d6d, { emissive: 0x550011 }), sx, ladTop + 0.1, ladZ, g);
  }
  for (let yy = 0.45; yy < TWR.H + 0.2; yy += 0.55) mesh(new THREE.BoxGeometry(1.3, 0.14, 0.16), rungM, 0, yy, ladZ + 0.02, g);
  // little sign at the ladder base
  {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ff4d6d'; ctx.fillRect(0, 0, 256, 96); ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 44px "Noto Sans Thai", Arial'; ctx.fillText('🪜 ปีนขึ้น!', 128, 50);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.72), new THREE.MeshBasicMaterial({ map: tex }));
    sg.position.set(1.75, 2.0, ladZ + 0.12); g.add(sg);
    mesh(new THREE.BoxGeometry(0.12, 2.0, 0.12), wm2, 1.75, 1.0, ladZ + 0.05, g);
  }
  // wide top deck with planks
  const D = TWR.half * 2;
  mesh(new THREE.BoxGeometry(D, 0.3, D), M(0xc48a45), 0, H, 0, g);
  for (let i = -3; i <= 3; i++) mesh(new THREE.BoxGeometry(D + 0.02, 0.04, 0.08), M(0x9c6a30), 0, H + 0.16, i * 0.9, g);
  // railings (with a gap at the ladder on the front side)
  const rh = 1.25, hp = TWR.half - 0.08;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(new THREE.BoxGeometry(0.22, rh + 0.2, 0.22), wm, sx * hp, H + 0.15 + rh / 2, sz * hp, g);
  for (const t of [-0.5, 0, 0.5]) {
    mesh(new THREE.BoxGeometry(0.18, rh, 0.18), wm, t * D, H + 0.15 + rh / 2, -hp, g);
    mesh(new THREE.BoxGeometry(0.18, rh, 0.18), wm, -hp, H + 0.15 + rh / 2, t * D, g);
    mesh(new THREE.BoxGeometry(0.18, rh, 0.18), wm, hp, H + 0.15 + rh / 2, t * D, g);
  }
  for (const yy of [rh * 0.55, rh + 0.1]) {
    mesh(new THREE.BoxGeometry(D, 0.16, 0.16), M(0xffc21a), 0, H + 0.15 + yy, -hp, g);
    mesh(new THREE.BoxGeometry(0.16, 0.16, D), M(0xffc21a), -hp, H + 0.15 + yy, 0, g);
    mesh(new THREE.BoxGeometry(0.16, 0.16, D), M(0xffc21a), hp, H + 0.15 + yy, 0, g);
    // front rail: two pieces leaving a gap for the ladder
    const seg = TWR.half - 0.85;
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(seg, 0.16, 0.16), M(0xffc21a), sx * (0.85 + seg / 2), H + 0.15 + yy, hp, g);
  }
  for (const sx of [-0.85, 0.85]) mesh(new THREE.BoxGeometry(0.18, rh, 0.18), wm, sx, H + 0.15 + rh / 2, hp, g);
  // glowing signal brazier in the back-left corner (keeps the deck open for walking)
  mesh(new THREE.CylinderGeometry(0.75, 0.45, 0.55, 10), M(0x555a60), -2.1, H + 0.42, -2.1, g);
  mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.3, 6), M(0x555a60), -2.1, H + 0.15, -2.1, g);
  makeFlame(g, -2.1, H + 0.65, -2.1, 1.7);
  // flag
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 3, 5), wm2, 2.6, H + 1.6, -2.6, g);
  mesh(new THREE.BoxGeometry(1.4, 0.8, 0.05), M(0xff3b3b), 3.3, H + 2.6, -2.6, g);
  // colliders: block walking through the tower body from the ground, ladder front stays reachable
  towerColliders.length = 0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) towerColliders.push(addCollider(TOWER.x + sx * 1.4, TOWER.z + sz * 1.4, 1.1));
  towerGroup = g;
}
const towerColliders = [];
function onTowerDeck(x, z) { return TWR.built && Math.abs(x - TOWER.x) <= TWR.half + 0.05 && Math.abs(z - TOWER.z) <= TWR.half + 0.05; }
function nearLadderBase() { return TWR.built && !player.onTower && !climb.active && player.z > TWR.ladderZ - 0.6 && Math.hypot(player.x - TWR.ladderX, player.z - TWR.ladderZ) < 3.4; }
function nearLadderTop() { return TWR.built && player.onTower && !climb.active && Math.hypot(player.x - TWR.ladderX, player.z - (TOWER.z + TWR.half)) < 2.0; }
function startClimb(dir) {
  if (climb.active || !TWR.built) return;
  clearAllInput();
  climb.active = true; climb.dir = dir; climb.t = 0;
  climb.fromY = player.y;
  player.x = TWR.ladderX; player.z = TWR.ladderZ + 0.25;
  player.vy = 0; player.onGround = false;
  player.heading = Math.PI; // face the ladder (-z)
  sfx.climb();
}
function launchFireworks() {
  const bx = TOWER.x - 2.1, bz = TOWER.z - 2.1;
  let n = 0;
  const iv = setInterval(() => {
    firework(TOWER.x + rr(-9, 9), TWR.deckY + rr(7, 13), TOWER.z + rr(-9, 9));
    sfx.firework();
    if (++n >= 5) clearInterval(iv);
  }, 380);
  burst(bx, TWR.deckY + 1.5, bz, [0xff3b3b, 0xffd43b, 0x51cf66, 0x4dabf7], 20, 4);
  toast('🎆 พลุ! FIREWORKS!', 1200);
}

const raft = { built: false, group: null, x: DOCK.x1 + 1.2, z: 3.9, heading: 0, boarded: false };
function buildRaft() {
  const g = new THREE.Group(); scene.add(g);
  const lm = M(0xc08a4e), lm2 = M(0xa06c36);
  for (let i = 0; i < 7; i++) { const log = mesh(new THREE.CylinderGeometry(0.26, 0.26, 4.2, 8), i % 2 ? lm : lm2, 0, 0, -1.5 + i * 0.5, g); log.rotation.z = Math.PI / 2; }
  for (const xx of [-1.2, 1.2]) mesh(new THREE.BoxGeometry(0.3, 0.16, 3.6), M(0x7a4a22), xx, 0.3, 0, g);
  // mast & sail
  mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.6, 6), M(0x7a4a22), 0, 2.3, -1.35, g);
  const sailShape = new THREE.Shape(); sailShape.moveTo(0, 0); sailShape.lineTo(1.9, 0.3); sailShape.quadraticCurveTo(1.4, 1.8, 0, 3.4); sailShape.closePath();
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), new THREE.MeshLambertMaterial({ color: 0xfffaf0, side: THREE.DoubleSide }));
  sail.position.set(0.1, 0.9, -1.3); sail.rotation.y = Math.PI / 2; sail.castShadow = true; g.add(sail);
  const sail2 = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), new THREE.MeshLambertMaterial({ color: 0xff6b6b, side: THREE.DoubleSide }));
  sail2.position.set(-0.1, 0.9, -1.3); sail2.rotation.y = -Math.PI / 2; sail2.scale.x = 0.7; g.add(sail2);
  mesh(new THREE.BoxGeometry(0.6, 0.4, 0.05), M(0xffd43b), 0, 4.5, -1.05, g);
  raft.group = g; raft.built = true;
  raft.x = DOCK.x1 + 1.2; raft.z = 3.9;
  g.position.set(raft.x, 0.1, raft.z);
}

// ---------- player character ----------
const player = { x: 2, z: 14, y: 0, vy: 0, heading: Math.PI, speed: 0, onGround: true, swimming: false, boost: 0, walkPhase: 0 };
player.y = terrainHeight(player.x, player.z);
const char = new THREE.Group(); scene.add(char);
const skin = M(0xffd2a6), shirt = M(0xff5d5d), shorts = M(0x2f7de1), hair = M(0x3b2414);
const body = mesh(new THREE.BoxGeometry(0.8, 0.8, 0.5), shirt, 0, 1.15, 0, char);
mesh(new THREE.BoxGeometry(0.84, 0.22, 0.54), M(0xffffff), 0, 1.42, 0, char);
const head = mesh(new THREE.SphereGeometry(0.46, 16, 12), skin, 0, 2.0, 0, char);
const hairCap = mesh(new THREE.SphereGeometry(0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 2.03, 0, char);
// straw hat
const hat = new THREE.Group(); hat.position.set(0, 2.3, 0); char.add(hat);
mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.06, 16), M(0xf2d27a), 0, 0, 0, hat);
mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.36, 14), M(0xf2d27a), 0, 0.2, 0, hat);
mesh(new THREE.CylinderGeometry(0.465, 0.47, 0.1, 14), M(0xff4d6d), 0, 0.1, 0, hat);
const eyeM = M(0x1b1b1b), whiteM = M(0xffffff);
for (const sx of [-0.17, 0.17]) {
  mesh(new THREE.SphereGeometry(0.1, 8, 6), whiteM, sx, 2.03, 0.4, char).scale.z = 0.5;
  mesh(new THREE.SphereGeometry(0.06, 8, 6), eyeM, sx, 2.03, 0.45, char).scale.z = 0.5;
}
const smile = mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 10, Math.PI), M(0xc0392b), 0, 1.86, 0.43, char); smile.rotation.z = Math.PI;
for (const sx of [-0.3, 0.3]) mesh(new THREE.SphereGeometry(0.07, 6, 5), M(0xff9aa8), sx, 1.92, 0.36, char).scale.z = 0.4;
const armL = new THREE.Group(), armR = new THREE.Group();
armL.position.set(-0.5, 1.5, 0); armR.position.set(0.5, 1.5, 0); char.add(armL); char.add(armR);
mesh(new THREE.BoxGeometry(0.22, 0.62, 0.24), skin, 0, -0.3, 0, armL); mesh(new THREE.BoxGeometry(0.24, 0.26, 0.26), shirt, 0, -0.05, 0, armL);
mesh(new THREE.BoxGeometry(0.22, 0.62, 0.24), skin, 0, -0.3, 0, armR); mesh(new THREE.BoxGeometry(0.24, 0.26, 0.26), shirt, 0, -0.05, 0, armR);
const legL = new THREE.Group(), legR = new THREE.Group();
legL.position.set(-0.2, 0.76, 0); legR.position.set(0.2, 0.76, 0); char.add(legL); char.add(legR);
for (const l of [legL, legR]) { mesh(new THREE.BoxGeometry(0.28, 0.3, 0.32), shorts, 0, -0.12, 0, l); mesh(new THREE.BoxGeometry(0.24, 0.42, 0.26), skin, 0, -0.46, 0, l); mesh(new THREE.BoxGeometry(0.28, 0.12, 0.38), M(0xff9f1c), 0, -0.7, 0.05, l); }
const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 }));
shadowBlob.rotation.x = -Math.PI / 2; scene.add(shadowBlob);

// ---------- critters ----------
const crabs = [];
function makeCrab(cx, cz, range) {
  const g = new THREE.Group(); scene.add(g);
  const red = M(0xff3b30), red2 = M(0xd62828);
  mesh(new THREE.SphereGeometry(0.42, 10, 8), red, 0, 0.3, 0, g).scale.set(1.25, 0.6, 0.9);
  for (const sx of [-0.18, 0.18]) { mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 4), red2, sx, 0.6, 0.2, g); mesh(new THREE.SphereGeometry(0.08, 6, 5), whiteM, sx, 0.78, 0.2, g); mesh(new THREE.SphereGeometry(0.04, 5, 4), eyeM, sx, 0.79, 0.27, g); }
  const claws = [];
  for (const sx of [-1, 1]) { const c = mesh(new THREE.SphereGeometry(0.2, 8, 6), red, sx * 0.62, 0.32, 0.3, g); c.scale.set(1, 0.7, 1.2); claws.push(c); }
  const legs = [];
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = mesh(new THREE.BoxGeometry(0.36, 0.06, 0.07), red2, sx * 0.5, 0.18, -0.2 + i * 0.2, g); l.rotation.z = sx * -0.5; legs.push(l); }
  crabs.push({ g, cx, cz, range, a: rr(0, 6), sp: rr(0.4, 0.8), t: rr(0, 10), legs, claws });
}
makeCrab(6, 23, 4); makeCrab(-8, 25, 3); makeCrab(18, 16, 3.5); makeCrab(-20, 18, 3); makeCrab(84, 22, 3);

const fish = [];
function makeFish(cx, cz, rad, color) {
  const g = new THREE.Group(); scene.add(g);
  const fm = M(color);
  const b = mesh(new THREE.SphereGeometry(0.35, 10, 8), fm, 0, 0, 0, g); b.scale.set(1.6, 0.9, 0.6);
  const tail = mesh(new THREE.ConeGeometry(0.25, 0.4, 4), fm, -0.7, 0, 0, g); tail.rotation.z = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.05, 5, 4), eyeM, 0.4, 0.08, 0.16, g);
  fish.push({ g, cx, cz, rad, a: rr(0, 6), sp: rr(0.5, 0.9), t: rr(0, 5), period: rr(3.5, 6) });
}
makeFish(38, 10, 6, 0xff9f1c); makeFish(-36, 8, 5, 0x4dabf7); makeFish(10, -38, 6, 0xff6b9d); makeFish(60, -20, 7, 0xffd43b); makeFish(-30, 40, 5, 0x69db7c); makeFish(-60, -40, 6, 0xff922b); makeFish(84, -8, 5, 0xf783ac);

const gulls = [];
function makeGull(cx, cz, rad, h, sp) {
  const g = new THREE.Group(); scene.add(g);
  const wm = M(0xffffff), gm = M(0xd0d7de);
  mesh(new THREE.SphereGeometry(0.35, 8, 6), wm, 0, 0, 0, g).scale.set(1.6, 0.8, 0.8);
  mesh(new THREE.SphereGeometry(0.22, 8, 6), wm, 0.5, 0.15, 0, g);
  const beak = mesh(new THREE.ConeGeometry(0.08, 0.3, 5), M(0xffa500), 0.78, 0.12, 0, g); beak.rotation.z = -Math.PI / 2;
  const wl = mesh(new THREE.BoxGeometry(0.5, 0.05, 1.5), gm, 0, 0.1, 0.9, g), wr = mesh(new THREE.BoxGeometry(0.5, 0.05, 1.5), gm, 0, 0.1, -0.9, g);
  wl.castShadow = wr.castShadow = false;
  gulls.push({ g, cx, cz, rad, h, sp, a: rr(0, 6), wl, wr });
}
makeGull(0, 0, 34, 16, 0.35); makeGull(0, 0, 26, 20, -0.28); makeGull(82, 14, 18, 14, 0.5); makeGull(-55, 0, 30, 18, 0.3);

// ---------- particles ----------
const particles = [];
const partGeo = new THREE.SphereGeometry(0.14, 6, 5);
function burst(x, y, z, colors, n, power) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
    m.position.set(x, y, z); scene.add(m);
    const a = rr(0, Math.PI * 2), s = rr(0.4, 1) * (power || 4);
    particles.push({ m, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rr(2, 6) * (power || 4) / 4, life: rr(0.7, 1.3), grav: 9 });
  }
}
const fireworks = [];
function firework(x, y, z) {
  const colors = [0xff3b3b, 0xffd43b, 0x51cf66, 0x4dabf7, 0xf783ac, 0xffffff];
  const col = colors[Math.floor(Math.random() * colors.length)];
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: i % 3 ? col : 0xffffff }));
    m.position.set(x, y, z); m.scale.setScalar(1.6); scene.add(m);
    const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), s = 5 + Math.random() * 4;
    particles.push({ m, vx: Math.sin(ph) * Math.cos(th) * s, vy: Math.cos(ph) * s, vz: Math.sin(ph) * Math.sin(th) * s, life: 1.6, grav: 3 });
  }
}

// floating pickup icons (emoji sprites)
function emojiSprite(emoji) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d'); ctx.font = '100px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 70);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.2, 1.2, 1); scene.add(sp);
  return sp;
}
const floaters = [];
const EMOJI = { wood: '🪵', stone: '🪨', coconut: '🥥', treasure: '💎' };
function floater(emoji, x, y, z) { const sp = emojiSprite(emoji); sp.position.set(x, y, z); floaters.push({ sp, life: 1.2 }); }

// interact marker: bouncing arrow above nearest interactable
const marker = (() => {
  const g = new THREE.Group(); scene.add(g);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 4), new THREE.MeshBasicMaterial({ color: 0xffe14d }));
  cone.rotation.x = Math.PI; g.add(cone);
  g.visible = false; return g;
})();

// ---------- audio ----------
let actx = null, soundOn = true;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); }
function tone(freq, dur, type, vol, slide, delay) {
  if (!actx || !soundOn) return;
  const t0 = actx.currentTime + (delay || 0);
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol, freq) {
  if (!actx || !soundOn) return;
  const n = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = actx.createBufferSource(); src.buffer = buf;
  const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 800;
  const g = actx.createGain(); g.gain.value = vol || 0.3;
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start();
}
const sfx = {
  pop: () => tone(520, 0.12, 'sine', 0.25, 500),
  chop: () => { noise(0.12, 0.5, 500); tone(160, 0.1, 'square', 0.12, -60); },
  clack: () => { noise(0.08, 0.5, 1800); tone(900, 0.06, 'triangle', 0.1, -300); },
  chime: () => { tone(880, 0.18, 'triangle', 0.2); tone(1320, 0.25, 'triangle', 0.18, 0, 0.08); tone(1760, 0.35, 'sine', 0.15, 0, 0.16); },
  chest: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'triangle', 0.2, 0, i * 0.08)); },
  build: () => { noise(0.1, 0.4, 700); tone(300, 0.12, 'square', 0.1, 0, 0.1); noise(0.1, 0.4, 700); [392, 523, 659, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.18, 0, 0.25 + i * 0.09)); },
  jump: () => tone(300, 0.18, 'sine', 0.18, 300),
  eat: () => { tone(400, 0.1, 'square', 0.1, 200); tone(700, 0.2, 'sine', 0.2, 600, 0.1); tone(1200, 0.25, 'sine', 0.15, 400, 0.22); },
  splash: () => noise(0.4, 0.35, 1200),
  nope: () => tone(220, 0.2, 'sawtooth', 0.1, -80),
  firework: () => { noise(0.5, 0.4, 400); [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, 0, i * 0.1)); },
  click: () => tone(660, 0.07, 'triangle', 0.15, 100),
  climb: () => { [330, 392, 440, 523].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, 0, i * 0.1)); },
};

// ---------- game state ----------
const res = { wood: 0, stone: 0, coconut: 0, treasure: 0 };
const RECIPES = [
  { id: 'campfire', icon: '🔥', th: 'กองไฟ', en: 'Campfire', cost: { wood: 3, stone: 2 } },
  { id: 'hut', icon: '🏕️', th: 'กระท่อม', en: 'Island Hut', cost: { wood: 6, stone: 3 } },
  { id: 'raft', icon: '🛶', th: 'แพไม้', en: 'Wooden Raft', cost: { wood: 8, coconut: 2 } },
  { id: 'tower', icon: '🗼', th: 'หอคอยสัญญาณ', en: 'Signal Tower', cost: { wood: 10, stone: 6, treasure: 1 } },
];
const RESICON = { wood: '🪵', stone: '🪨', coconut: '🥥', treasure: '💎' };
let started = false, won = false;

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
let toastTimer = 0;
function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms || 1500); }
function updateHUD() {
  for (const [k, id] of [['wood', 'cWood'], ['stone', 'cStone'], ['coconut', 'cCoco'], ['treasure', 'cGem']]) {
    const el = $(id), n = el.querySelector('.n');
    if (n.textContent !== String(res[k])) { n.textContent = res[k]; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }
  $('btnEat').style.display = res.coconut > 0 && !raft.boarded ? 'flex' : 'none';
  updateGoal();
  updateBuildMenu();
}
function updateGoal() {
  let th, en;
  if (!built.campfire) {
    if (res.wood < 3 || res.stone < 2) { th = 'เป้าหมาย: เก็บไม้ 3 ชิ้น หิน 2 ก้อน สร้างกองไฟ 🔥'; en = 'Goal: Collect 3 wood & 2 stone, build a Campfire'; }
    else { th = 'เป้าหมาย: กด 🔨 สร้าง แล้วสร้างกองไฟ 🔥'; en = 'Goal: Tap BUILD and make a Campfire'; }
  } else if (!built.hut) { th = 'เป้าหมาย: สร้างกระท่อม 🏕️ (ไม้ 6 หิน 3)'; en = 'Goal: Build an Island Hut (6 wood, 3 stone)'; }
  else if (!built.raft) { th = 'เป้าหมาย: สร้างแพไม้ 🛶 (ไม้ 8 มะพร้าว 2) ไปเกาะอื่น!'; en = 'Goal: Build a Raft (8 wood, 2 coconuts) to visit other islands!'; }
  else if (!built.tower) {
    if (res.treasure < 1) { th = 'เป้าหมาย: ขึ้นแพ 🛶 ไปเกาะสมบัติ เปิดหีบสมบัติ 💎'; en = 'Goal: Board the raft and find treasure chests 💎'; }
    else { th = 'เป้าหมาย: สร้างหอคอยสัญญาณ 🗼 (ไม้ 10 หิน 6 สมบัติ 1)'; en = 'Goal: Build the Signal Tower (10 wood, 6 stone, 1 treasure)'; }
  } else { th = 'สุดยอด! สำรวจเกาะทั้งหมดได้เลย 🌴✨'; en = 'Amazing! Explore all the islands!'; }
  $('goalTh').textContent = th; $('goalEn').textContent = en;
}
function updateBuildMenu() {
  const grid = $('buildGrid');
  grid.innerHTML = '';
  for (const r of RECIPES) {
    const b = document.createElement('button'); b.className = 'bitem'; b.dataset.id = r.id;
    const done = built[r.id];
    const afford = Object.entries(r.cost).every(([k, v]) => res[k] >= v);
    if (done) b.classList.add('done'); else if (!afford) b.classList.add('no');
    const cost = Object.entries(r.cost).map(([k, v]) => RESICON[k] + v).join(' ');
    b.innerHTML = '<span class="big">' + r.icon + '</span><span class="nm">' + r.th + '</span><span class="en">' + r.en + '</span><span class="cost">' + (done ? '✅ สร้างแล้ว BUILT' : cost) + '</span>';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); tryBuild(r.id); });
    grid.appendChild(b);
  }
}
function openBuild() { clearAllInput(); audio(); sfx.click(); updateBuildMenu(); $('buildMenu').classList.add('show'); }
function closeBuild() { clearAllInput(); $('buildMenu').classList.remove('show'); }
function tryBuild(id) {
  audio();
  const r = RECIPES.find(x => x.id === id);
  if (built[id]) { toast('สร้างแล้ว ✅ Already built!'); sfx.pop(); return; }
  const missing = Object.entries(r.cost).filter(([k, v]) => res[k] < v);
  if (missing.length) { toast('ของไม่พอ! Need more ' + missing.map(([k, v]) => RESICON[k] + (v - res[k])).join(' ')); sfx.nope(); return; }
  for (const [k, v] of Object.entries(r.cost)) res[k] -= v;
  built[id] = true;
  closeBuild();
  sfx.build();
  if (id === 'campfire') { buildCampfire(); burst(CAMP.x, terrainHeight(CAMP.x, CAMP.z) + 1, CAMP.z, [0xff7a1a, 0xffe45c, 0xff3b3b], 30, 4); toast('🔥 สร้างกองไฟแล้ว!\nCampfire built!'); }
  if (id === 'hut') { buildHut(); burst(HUT.x, terrainHeight(HUT.x, HUT.z) + 2, HUT.z, [0xd9a05b, 0xe8c468, 0xffffff], 30, 5); toast('🏕️ สร้างกระท่อมแล้ว!\nHut built! Walk inside!'); }
  if (id === 'raft') { buildRaft(); burst(raft.x, 1, raft.z, [0xc08a4e, 0xffffff, 0x7bdff2], 30, 4); sfx.splash(); toast('🛶 แพไม้พร้อมแล้ว! ไปที่ท่าเรือ\nRaft ready at the dock!'); }
  if (id === 'tower') { buildTower(); celebrate(); }
  updateHUD();
}
function celebrate() {
  won = true;
  toast('🗼 หอคอยสัญญาณติดไฟแล้ว!\nSignal Tower lit!', 2500);
  let n = 0;
  const iv = setInterval(() => {
    firework(TOWER.x + rr(-14, 14), terrainHeight(TOWER.x, TOWER.z) + rr(16, 24), TOWER.z + rr(-14, 14));
    sfx.firework();
    if (++n >= 10) { clearInterval(iv); setTimeout(() => { clearAllInput(); $('win').classList.add('show'); }, 600); }
  }, 450);
}

// ---------- input ----------
const input = { f: false, b: false, l: false, r: false };
const touchUsed = () => document.body.classList.add('touch');
const holdButtons = [];
function bindHold(el, on, off) {
  const st = { el, ids: new Set(), on, off, active: false };
  holdButtons.push(st);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); audio();
    st.ids.add(e.pointerId);
    try { el.setPointerCapture(e.pointerId); } catch (x) {}
    if (!st.active) { st.active = true; el.classList.add('pressed'); touchUsed(); on(); }
  });
  const end = (e) => releaseHoldPointer(st, e.pointerId);
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
function releaseHold(st) {
  st.ids.clear();
  if (st.active) { st.active = false; st.el.classList.remove('pressed'); if (st.off) st.off(); }
}
function releaseHoldPointer(st, id) {
  if (st.ids.delete(id) && st.ids.size === 0) releaseHold(st);
}
// Clear every held button + keyboard direction. Used whenever input could be left "stuck".
function clearAllInput() {
  for (const st of holdButtons) releaseHold(st);
  input.f = input.b = input.l = input.r = false;
  for (const k in keys) keys[k] = false;
}
// Window-level safety net: a release that happens outside the button, a cancelled touch,
// the app losing focus, or the tab going to the background must never leave a direction held.
const releaseAnywhere = (e) => { for (const st of holdButtons) releaseHoldPointer(st, e.pointerId); };
window.addEventListener('pointerup', releaseAnywhere, true);
window.addEventListener('pointercancel', releaseAnywhere, true);
const lastTouchEnd = (e) => { if (!e.touches || e.touches.length === 0) clearAllInput(); };
window.addEventListener('touchend', lastTouchEnd, { capture: true, passive: true });
window.addEventListener('touchcancel', lastTouchEnd, { capture: true, passive: true });
window.addEventListener('blur', () => clearAllInput());
document.addEventListener('visibilitychange', () => { if (document.hidden) clearAllInput(); });
window.addEventListener('pagehide', () => clearAllInput());

for (const id of ['btnUp', 'btnDown', 'btnLeft', 'btnRight']) { const el = $(id); const k = el.dataset.k; bindHold(el, () => { input[k] = true; }, () => { input[k] = false; }); }
bindHold($('btnJump'), () => jump());
bindHold($('btnAct'), () => doAction());
bindHold($('btnBuild'), () => { if ($('buildMenu').classList.contains('show')) closeBuild(); else openBuild(); });
bindHold($('btnRaft'), () => toggleRaft());
bindHold($('btnEat'), () => eatCoconut());
$('closeBuild').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.click(); closeBuild(); });
$('winBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); clearAllInput(); $('win').classList.remove('show'); });
$('soundBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); soundOn = !soundOn; $('soundBtn').textContent = soundOn ? '🔊' : '🔇'; });
$('playBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); audio(); sfx.chime(); $('start').classList.remove('show'); started = true; clearAllInput(); });

const keys = {};
window.addEventListener('keydown', (e) => {
  const c = e.code; keys[c] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
  if (e.repeat) return;
  audio();
  if (c === 'Space') jump();
  if (c === 'KeyE') doAction();
  if (c === 'KeyB') { if ($('buildMenu').classList.contains('show')) closeBuild(); else openBuild(); }
  if (c === 'KeyC') eatCoconut();
  if (c === 'KeyF') toggleRaft();
  if (!$('start').classList.contains('show')) started = true; else if (c === 'Enter' || c === 'Space') { $('start').classList.remove('show'); started = true; clearAllInput(); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// camera orbit by dragging on the canvas / empty screen
let camYaw = 0, camPitch = 0.42, camDist = 11;
let dragId = null, dragX = 0, dragY = 0, dragMoved = 0;
window.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas) return;
  if (dragId !== null) return;
  dragId = e.pointerId; dragX = e.clientX; dragY = e.clientY; dragMoved = 0; audio();
});
window.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragId) return;
  const dx = e.clientX - dragX, dy = e.clientY - dragY; dragX = e.clientX; dragY = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  camYaw -= dx * 0.006;
  camPitch = clamp(camPitch + dy * 0.004, 0.08, 1.2);
  if (e.pointerType === 'touch') touchUsed();
});
const endDrag = (e) => { if (e.pointerId === dragId) dragId = null; };
window.addEventListener('pointerup', endDrag); window.addEventListener('pointercancel', endDrag);
window.addEventListener('wheel', (e) => { camDist = clamp(camDist + e.deltaY * 0.01, 5, 20); }, { passive: true });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

// ---------- actions ----------
function jump() {
  if (!started || raft.boarded || climb.active) return;
  if (nearLadderBase()) { startClimb(1); return; }
  if (nearLadderTop()) { startClimb(-1); return; }
  if (player.onGround) { player.vy = 8.2; player.onGround = false; sfx.jump(); }
}
function eatCoconut() {
  if (res.coconut <= 0) { toast('ไม่มีมะพร้าว 🥥 No coconuts'); sfx.nope(); return; }
  res.coconut--; player.boost = 6; sfx.eat();
  $('boost').classList.add('show'); setTimeout(() => $('boost').classList.remove('show'), 2500);
  burst(player.x, player.y + 2, player.z, [0xffffff, 0x8a5a2b, 0xffe066], 14, 3);
  updateHUD();
}
function nearestTarget() {
  // returns {kind, obj, d}
  let best = null;
  const px = raft.boarded ? raft.x : player.x, pz = raft.boarded ? raft.z : player.z;
  if (raft.boarded) return { kind: 'leave', d: 0 };
  if (player.onTower) return { kind: 'fireworks', d: 0 };
  if (nearLadderBase()) return { kind: 'climb', d: 0 };
  if (raft.built) {
    const d = Math.hypot(raft.x - px, raft.z - pz);
    if (d < 7.5 || (nearDock(px, pz) && d < 11)) best = { kind: 'board', d };
  }
  for (const c of chests) { if (c.open) continue; const d = Math.hypot(c.x - px, c.z - pz); if (d < c.radius && (!best || d < best.d)) best = { kind: 'chest', obj: c, d }; }
  for (const n of nodes) { if (!n.ready) continue; const d = Math.hypot(n.x - px, n.z - pz); if (d < n.radius && (!best || d < best.d)) best = { kind: n.type, obj: n, d }; }
  return best;
}
function addRes(k, n) { res[k] += n; }
function doAction() {
  if (!started) return;
  const t = nearestTarget();
  if (!t) {
    if (res.coconut > 0) { eatCoconut(); return; }
    toast('เดินเข้าไปใกล้ต้นไม้ หิน หรือหีบ 🌴\nWalk close to a tree, rock or chest'); sfx.pop(); return;
  }
  if (t.kind === 'board' || t.kind === 'leave') { toggleRaft(); return; }
  if (t.kind === 'climb') { startClimb(1); return; }
  if (t.kind === 'fireworks') { launchFireworks(); return; }
  if (t.kind === 'chest') {
    const c = t.obj; c.open = true;
    c.lid.rotation.x = -1.9;
    const gems = 2 + Math.floor(Math.random() * 2);
    addRes('treasure', gems);
    if (Math.random() < 0.5) addRes('coconut', 1);
    sfx.chest();
    burst(c.x, c.group.position.y + 1, c.z, [0xffd43b, 0x00e5ff, 0xff4fd8, 0xffffff, 0x69db7c], 50, 5);
    floater('💎', c.x, c.group.position.y + 2, c.z);
    toast('💎 เปิดหีบสมบัติ! +' + gems + ' สมบัติ\nTreasure chest opened!');
    updateHUD(); return;
  }
  const n = t.obj;
  n.ready = false; n.timer = n.type === 'crystal' ? 40 : 22;
  const got = {};
  for (const d of n.drops) got[d] = (got[d] || 0) + 1;
  if (n.type === 'palm') {
    sfx.chop();
    // shake
    n.shake = 0.6;
    n.cocos.forEach(c => c.visible = false);
    burst(n.x, n.group.position.y + 1.2, n.z, [0xa8703a, 0x6b3f1e, 0x3fd15a], 16, 3);
  } else if (n.type === 'rock') {
    sfx.clack(); n.mesh.scale.multiplyScalar(0.6); burst(n.x, n.mesh.position.y + 0.5, n.z, [0x9aa3ad, 0xd0d5da], 14, 3);
  } else if (n.type === 'berry') {
    sfx.pop(); n.berries.forEach(b => b.visible = false); burst(n.x, n.group.position.y + 1, n.z, [0xff3b6b, 0x45cc4c], 12, 3);
  } else if (n.type === 'crystal') {
    sfx.chime(); n.mesh.visible = false; burst(n.x, n.mesh.position.y + 0.5, n.z, [0x9d4edd, 0x00e5ff, 0xffffff], 24, 4);
  }
  let msg = [];
  for (const [k, v] of Object.entries(got)) { addRes(k, v); msg.push('+' + v + ' ' + EMOJI[k]); floater(EMOJI[k], n.x + rr(-0.5, 0.5), terrainHeight(n.x, n.z) + 2.2, n.z); }
  if (n.type !== 'crystal' && n.type !== 'palm') sfx.pop();
  toast(msg.join('  '), 1100);
  updateHUD();
}
function toggleRaft() {
  if (!raft.built) return;
  if (raft.boarded) {
    // leave: find land nearby
    let spot = null;
    for (let rad = 2.5; rad <= 9 && !spot; rad += 0.5) {
      for (let i = 0; i < 24 && !spot; i++) {
        const a = i / 24 * Math.PI * 2, x = raft.x + Math.cos(a) * rad, z = raft.z + Math.sin(a) * rad;
        if (terrainHeight(x, z) > 0.25 || onDock(x, z)) spot = [x, z];
      }
    }
    if (!spot) {
      // far from shore: hop into the water next to the raft and swim (no items lost)
      spot = [raft.x - Math.cos(raft.heading) * 2.6, raft.z + Math.sin(raft.heading) * 2.6];
    }
    raft.boarded = false; clearAllInput();
    player.x = spot[0]; player.z = spot[1]; player.y = groundAt(player.x, player.z); player.vy = 0;
    char.visible = true; sfx.splash();
  } else {
    const d = Math.hypot(raft.x - player.x, raft.z - player.z);
    if (!(d < 7.5 || (nearDock(player.x, player.z) && d < 11))) return;
    raft.boarded = true; clearAllInput(); sfx.splash();
    toast('🛶 ขึ้นแพแล้ว! บังคับด้วยปุ่มทิศทาง\nOn the raft! Steer with the D-pad', 1600);
  }
  updateRaftBtn(); updateHUD();
}
function updateRaftBtn() {
  const b = $('btnRaft');
  if (raft.boarded) { b.style.display = 'flex'; $('raftTh').textContent = 'ลงแพ'; $('raftEn').textContent = 'LEAVE RAFT'; }
  else if (raft.built && (Math.hypot(raft.x - player.x, raft.z - player.z) < 7.5 || (nearDock(player.x, player.z) && Math.hypot(raft.x - player.x, raft.z - player.z) < 11))) { b.style.display = 'flex'; $('raftTh').textContent = 'ขึ้นแพ'; $('raftEn').textContent = 'BOARD RAFT'; }
  else b.style.display = 'none';
}

// ---------- movement helpers ----------
function groundAt(x, z) { if (player.onTower && onTowerDeck(x, z)) return TWR.deckY; const h = terrainHeight(x, z); return onDock(x, z) ? Math.max(h, DOCK.top) : h; }
function blocked(x, z, r) {
  for (const c of colliders) { if (player.onTower && towerColliders.includes(c)) continue; if (c.on && Math.hypot(c.x - x, c.z - z) < c.r + r) return true; }
  return false;
}
function raftBlocked(x, z) {
  // raft cannot go onto land higher than shallow water
  if (terrainHeight(x, z) > -0.25) return true;
  for (const isl of islands) {}
  if (onDock(x, z)) return true;
  if (Math.hypot(x, z) > 150) return true;
  return false;
}
function resolveMove(px, pz, nx, nz, r, isRaft) {
  const test = isRaft ? (x, z) => raftBlocked(x, z) : (x, z) => blocked(x, z, r);
  if (!test(nx, nz)) return [nx, nz];
  if (!test(nx, pz)) return [nx, pz];
  if (!test(px, nz)) return [px, nz];
  return [px, pz];
}

// ---------- camera occlusion: fade big objects (palm leaves etc.) between camera and player ----------
const occluders = [];
scene.traverse((o) => {
  if (!o.isMesh) return;
  let p = o, isChar = false; while (p) { if (p === char) isChar = true; p = p.parent; }
  if (isChar) return;
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  const r = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z);
  if (r > 1.1 && o.material && !Array.isArray(o.material) && !o.material.isShaderMaterial && o.material.opacity === 1 && o !== water) {
    o.material = o.material.clone();
    const wp = new THREE.Vector3();
    occluders.push({ o, r, wp, localC: o.geometry.boundingSphere.center.clone(), ws: new THREE.Vector3(), faded: false, origTransparent: o.material.transparent, origOpacity: o.material.opacity });
  }
});
const _ray = new THREE.Ray(), _hit = new THREE.Vector3(), _dir = new THREE.Vector3();
function updateOccluders() {
  _dir.copy(camTarget).sub(camera.position); const len = _dir.length(); _dir.normalize();
  _ray.set(camera.position, _dir);
  for (const c of occluders) {
    c.o.updateWorldMatrix(true, false);
    c.wp.copy(c.localC).applyMatrix4(c.o.matrixWorld);
    c.o.getWorldScale(c.ws);
    const wr = c.o.geometry.boundingSphere.radius * Math.max(c.ws.x, c.ws.y, c.ws.z);
    const cp = _ray.closestPointToPoint(c.wp, _hit);
    const along = _hit.distanceTo(camera.position);
    const d = _hit.distanceTo(c.wp);
    const between = along > 0.2 && along < len - 0.6;
    const block = between && d < wr * 0.9 + 0.3;
    const m = c.o.material;
    if (block) { if (!c.faded) { c.faded = true; m.transparent = true; } m.opacity = Math.max(0.18, m.opacity - 0.12); }
    else if (c.faded) { m.opacity = Math.min(1, m.opacity + 0.08); if (m.opacity >= 0.999) { m.opacity = c.origOpacity; m.transparent = c.origTransparent; c.faded = false; } }
  }
}

// ---------- main loop ----------
const clock = new THREE.Clock();
let time = 0;
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
let camInit = false;
let wasSwimming = false;

function updateActionButton() {
  const t = nearestTarget();
  const btn = $('btnAct');
  let th = 'เก็บ', en = 'COLLECT', hot = false;
  if (t) {
    hot = true;
    if (t.kind === 'chest') { th = 'เปิดหีบ'; en = 'OPEN'; }
    else if (t.kind === 'palm') { th = 'ตัด'; en = 'CHOP'; }
    else if (t.kind === 'board') { th = 'ขึ้นแพ'; en = 'BOARD'; }
    else if (t.kind === 'leave') { th = 'ลงแพ'; en = 'LEAVE'; }
    else if (t.kind === 'climb') { th = '🪜 ปีนขึ้น'; en = 'CLIMB'; }
    else if (t.kind === 'fireworks') { th = '🎆 จุดพลุ'; en = 'FIREWORKS'; }
    else if (t.kind === 'crystal') { th = 'เก็บ'; en = 'COLLECT'; }
  } else if (res.coconut > 0) { th = '🥥 กิน'; en = 'EAT'; }
  if ($('actTh').textContent !== th) { $('actTh').textContent = th; $('actEn').textContent = en; }
  btn.classList.toggle('hot', hot);
  // marker
  if (t && t.obj) { marker.visible = true; const o = t.obj; const base = o.group ? o.group.position.y : o.mesh.position.y; const top = t.kind === 'palm' ? base + 6.2 : t.kind === 'chest' ? base + 2.6 : base + 2.4; marker.position.set(o.x, top + Math.sin(time * 4) * 0.25, o.z); }
  else if (t && t.kind === 'climb') { marker.visible = true; marker.position.set(TWR.ladderX, TWR.baseY + 3.2 + Math.sin(time * 4) * 0.25, TWR.ladderZ + 0.3); }
  else if (t && t.kind === 'board') { marker.visible = true; marker.position.set(raft.x, 4.8 + Math.sin(time * 4) * 0.25, raft.z); }
  else marker.visible = false;
}

function update(dt) {
  time += dt;
  waterUniforms.uTime.value = time;
  for (const f of foams) { const s = 1 + Math.sin(time * 1.3 + f.position.x) * 0.015; f.scale.set(s, s, 1); f.material.opacity = 0.4 + 0.2 * Math.sin(time * 1.5 + f.position.z); }
  for (const c of clouds) { c.position.x += dt * 1.2; if (c.position.x > 180) c.position.x = -180; }

  // input -> direction relative to camera
  const fwd = (input.f || keys.KeyW || keys.ArrowUp ? 1 : 0) - (input.b || keys.KeyS || keys.ArrowDown ? 1 : 0);
  // left button turns the view left? Spec: LEFT/RIGHT. Use as strafe relative to camera (intuitive for kids)
  const strafe = (input.r || keys.KeyD || keys.ArrowRight ? 1 : 0) - (input.l || keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const menuOpen = $('buildMenu').classList.contains('show') || !started;
  let mx = 0, mz = 0;
  if (!menuOpen && (fwd || strafe)) {
    // camera forward on XZ: from camera to player = (-sin yaw, -cos yaw)
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = -fz, rz = fx; // right vector? check: right = forward × up => (fz? ) use (-fz, fx)
    mx = fx * fwd + rx * strafe; mz = fz * fwd + rz * strafe;
    const l = Math.hypot(mx, mz); mx /= l; mz /= l;
  }

  if (climb.active) {
    climb.t += dt;
    const u = Math.min(1, climb.t / climb.dur);
    const e = u * u * (3 - 2 * u);
    const gy = terrainHeight(TWR.ladderX, TWR.ladderZ + 1.2);
    if (climb.dir > 0) player.y = lerp(climb.fromY, TWR.deckY, e);
    else player.y = lerp(climb.fromY, gy, e);
    if (climb.dir > 0) { player.x = TWR.ladderX; player.z = TWR.ladderZ + 0.25; }
    player.heading = Math.PI;
    if (u >= 1) {
      climb.active = false; clearAllInput();
      if (climb.dir > 0) { player.onTower = true; player.x = TWR.ladderX; player.z = TOWER.z + TWR.half - 1.1; player.y = TWR.deckY; toast('🔭 ขึ้นถึงยอดหอคอยแล้ว! กด 🎆 จุดพลุ\nTop of the tower! Tap FIREWORKS', 2200); }
      else { player.onTower = false; player.x = TWR.ladderX; player.z = TWR.ladderZ + 1.3; player.y = gy; }
      player.onGround = true; player.vy = 0;
      sfx.pop();
    }
    char.position.set(player.x, player.y, player.z);
    char.rotation.y = player.heading; char.rotation.x = 0;
    const cp = climb.t * 9;
    armL.rotation.x = -2.6 + Math.sin(cp) * 0.5; armR.rotation.x = -2.6 - Math.sin(cp) * 0.5;
    legL.rotation.x = Math.sin(cp) * 0.6; legR.rotation.x = -Math.sin(cp) * 0.6;
    if (climb.dir < 0) char.rotation.y = 0; // facing outward while going down
    shadowBlob.visible = false;
  } else if (raft.boarded) {
    const sp = 9.5;
    if (mx || mz) {
      const nx = raft.x + mx * sp * dt, nz = raft.z + mz * sp * dt;
      const [rx, rz] = resolveMove(raft.x, raft.z, nx, nz, 1.8, true);
      raft.x = rx; raft.z = rz;
      const target = Math.atan2(mx, mz);
      let d = target - raft.heading; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      raft.heading += d * Math.min(1, dt * 6);
    }
    raft.group.position.set(raft.x, 0.12 + Math.sin(time * 2) * 0.08, raft.z);
    raft.group.rotation.set(Math.sin(time * 1.7) * 0.03, raft.heading, Math.cos(time * 1.3) * 0.04);
    player.x = raft.x + Math.sin(raft.heading) * 0.9; player.z = raft.z + Math.cos(raft.heading) * 0.9; player.y = raft.group.position.y + 0.3;
    char.position.set(player.x, player.y, player.z);
    char.rotation.y = raft.heading; char.rotation.x = 0;
    player.walkPhase += dt * 2;
    legL.rotation.x = legR.rotation.x = 0; armL.rotation.x = armR.rotation.x = -0.3;
  } else {
    if (player.boost > 0) player.boost -= dt;
    const gy = groundAt(player.x, player.z);
    const inWater = gy < -0.35 && !onDock(player.x, player.z);
    player.swimming = inWater;
    let sp = inWater ? 3.2 : 7.2;
    if (player.boost > 0) sp *= 1.6;
    if ((mx || mz) && fwd > 0 && nearLadderBase()) { startClimb(1); }
    if (player.onTower && !climb.active && (mx || mz)) {
      // walking into the ladder gap at the front edge -> climb down
      const frontEdge = TOWER.z + TWR.half - 0.75;
      if (player.z > frontEdge - 0.3 && Math.abs(player.x - TWR.ladderX) < 0.95 && mz > 0.3) { startClimb(-1); }
    }
    if (!climb.active && mx || !climb.active && mz) {
      const nx = player.x + mx * sp * dt, nz = player.z + mz * sp * dt;
      let [rx, rz] = resolveMove(player.x, player.z, nx, nz, 0.45, false);
      if (player.onTower) {
        const lim = TWR.half - 0.45;
        rx = clamp(rx, TOWER.x - lim, TOWER.x + lim);
        rz = clamp(rz, TOWER.z - lim, TOWER.z + lim);
        // brazier in back-left corner
        if (Math.hypot(rx - (TOWER.x - 2.1), rz - (TOWER.z - 2.1)) < 1.0) { rx = player.x; rz = player.z; }
      }
      // don't allow walking up too-steep? fine
      player.x = rx; player.z = rz;
      const target = Math.atan2(mx, mz);
      let d = target - player.heading; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      player.heading += d * Math.min(1, dt * 12);
      player.walkPhase += dt * (inWater ? 6 : 11) * (player.boost > 0 ? 1.4 : 1);
      player.speed = sp;
    } else player.speed = 0;
    // vertical
    const g2 = groundAt(player.x, player.z);
    if (player.swimming) {
      const swimY = WATER - 0.75 + Math.sin(time * 3) * 0.06;
      player.y = lerp(player.y, Math.max(swimY, g2), Math.min(1, dt * 6));
      player.vy = 0; player.onGround = true;
      if (!wasSwimming) { sfx.splash(); burst(player.x, 0.2, player.z, [0xffffff, 0x9be7ff], 14, 3); }
      // deep water: gentle current back toward nearest island shore
      let nearest = null, nd = 1e9;
      for (const isl of islands) { const d = Math.hypot(player.x - isl.x, player.z - isl.z) - isl.r; if (d < nd) { nd = d; nearest = isl; } }
      if (g2 < -1.7 && nearest) {
        const dx = nearest.x - player.x, dz = nearest.z - player.z, l = Math.hypot(dx, dz) || 1;
        player.x += dx / l * 2.2 * dt; player.z += dz / l * 2.2 * dt;
      }
    } else {
      player.vy -= 22 * dt;
      player.y += player.vy * dt;
      if (player.y <= g2) { player.y = g2; player.vy = 0; player.onGround = true; }
      else if (player.y > g2 + 0.05) player.onGround = false;
      // walk up slopes smoothly
      if (player.onGround) player.y = g2;
    }
    wasSwimming = player.swimming;
    char.position.set(player.x, player.y - (player.swimming ? 0.35 : 0), player.z);
    char.rotation.y = player.heading;
    char.rotation.x = player.swimming ? 0.9 : 0;
    const moving = (mx || mz) && !player.swimming;
    const sw = Math.sin(player.walkPhase) * (moving ? 0.7 : 0);
    legL.rotation.x = sw; legR.rotation.x = -sw;
    armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8;
    if (player.swimming) { armL.rotation.x = Math.sin(time * 6) * 0.8 - 0.5; armR.rotation.x = -Math.sin(time * 6) * 0.8 - 0.5; legL.rotation.x = Math.sin(time * 8) * 0.4; legR.rotation.x = -Math.sin(time * 8) * 0.4; }
    if (!player.onGround) { armL.rotation.x = -2.4; armR.rotation.x = -2.4; }
    char.position.y += moving ? Math.abs(Math.sin(player.walkPhase)) * 0.08 : 0;
  }
  shadowBlob.position.set(player.x, Math.max(groundAt(player.x, player.z), WATER) + 0.04, player.z);
  shadowBlob.visible = !raft.boarded && !player.swimming;
  if (raft.built && !raft.boarded) { raft.group.position.set(raft.x, 0.12 + Math.sin(time * 2) * 0.08, raft.z); raft.group.rotation.set(Math.sin(time * 1.7) * 0.03, raft.heading, Math.cos(time * 1.3) * 0.04); }

  // nodes respawn
  for (const n of nodes) {
    if (!n.ready) {
      n.timer -= dt;
      if (n.timer <= 0) {
        n.ready = true;
        if (n.type === 'palm') n.cocos.forEach(c => c.visible = true);
        if (n.type === 'rock') n.mesh.scale.multiplyScalar(1 / 0.6);
        if (n.type === 'berry') n.berries.forEach(b => b.visible = true);
        if (n.type === 'crystal') n.mesh.visible = true;
        burst(n.x, terrainHeight(n.x, n.z) + 1, n.z, [0xffffff, 0xb2f2bb], 6, 2);
      }
    }
    if (n.shake > 0) { n.shake -= dt; n.group.rotation.z = Math.sin(n.shake * 40) * 0.06 * n.shake; }
    if (n.type === 'crystal' && n.ready) { n.mesh.rotation.y += dt; n.mesh.position.y = terrainHeight(n.x, n.z) + 0.6 + Math.sin(time * 2 + n.x) * 0.1; }
  }
  for (const c of chests) { if (!c.open) { c.glow.material.opacity = 0.12 + 0.1 * Math.sin(time * 3 + c.x); c.glow.scale.setScalar(1 + 0.08 * Math.sin(time * 3)); } else c.glow.visible = false; }

  // flames
  for (const f of flames) {
    f.t += dt;
    const s = 1 + Math.sin(f.t * 13) * 0.12 + Math.sin(f.t * 7.3) * 0.08;
    f.outer.scale.set(1 + Math.sin(f.t * 9) * 0.08, s, 1 + Math.cos(f.t * 9) * 0.08);
    f.inner.scale.set(1, 1 + Math.sin(f.t * 15) * 0.15, 1);
    f.outer.rotation.y += dt * 2;
    f.light.intensity = 1.8 + Math.sin(f.t * 11) * 0.4;
    if (Math.random() < dt * 8) { const p = new THREE.Vector3(); f.g.getWorldPosition(p); const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0xffa500 : 0xffe45c })); m.scale.setScalar(0.5 * f.g.scale.x); m.position.set(p.x + rr(-0.2, 0.2), p.y + 0.8, p.z + rr(-0.2, 0.2)); scene.add(m); particles.push({ m, vx: rr(-0.4, 0.4), vy: rr(1.5, 3), vz: rr(-0.4, 0.4), life: 1.0, grav: -0.5 }); }
  }

  // critters
  for (const c of crabs) {
    c.t += dt; c.a += dt * c.sp;
    const x = c.cx + Math.sin(c.a) * c.range, z = c.cz + Math.cos(c.a * 0.7) * c.range * 0.5;
    c.g.position.set(x, terrainHeight(x, z) + Math.abs(Math.sin(c.t * 10)) * 0.04, z);
    c.g.rotation.y = Math.cos(c.a) > 0 ? Math.PI / 2 : -Math.PI / 2;
    c.legs.forEach((l, i) => l.rotation.x = Math.sin(c.t * 14 + i) * 0.4);
    c.claws.forEach((cl, i) => cl.position.y = 0.32 + Math.abs(Math.sin(c.t * 3 + i)) * 0.12);
  }
  for (const f of fish) {
    f.t += dt; f.a += dt * f.sp;
    const x = f.cx + Math.cos(f.a) * f.rad, z = f.cz + Math.sin(f.a) * f.rad;
    const ph = (f.t % f.period) / f.period;
    let y = -0.6, pitch = 0;
    if (ph < 0.25) { const u = ph / 0.25; y = -0.6 + Math.sin(u * Math.PI) * 2.4; pitch = Math.cos(u * Math.PI) * 1.0; }
    f.g.position.set(x, y, z);
    f.g.rotation.set(0, -f.a, pitch);
    if (ph < 0.25 && Math.random() < dt * 3) burst(x, 0.1, z, [0xffffff, 0x9be7ff], 2, 2);
  }
  for (const g of gulls) {
    g.a += dt * g.sp;
    const x = g.cx + Math.cos(g.a) * g.rad, z = g.cz + Math.sin(g.a) * g.rad;
    g.g.position.set(x, g.h + Math.sin(time * 1.5 + g.rad) * 0.8, z);
    g.g.rotation.y = -g.a + (g.sp > 0 ? 0 : Math.PI);
    const flap = Math.sin(time * 9 + g.rad) * 0.6;
    g.wl.rotation.x = flap; g.wr.rotation.x = -flap;
  }

  // particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life -= dt;
    p.vy -= p.grav * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    p.m.scale.multiplyScalar(1 - dt * 0.8);
    if (p.life <= 0) { scene.remove(p.m); p.m.material.dispose(); particles.splice(i, 1); }
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.life -= dt; f.sp.position.y += dt * 1.6; f.sp.material.opacity = clamp(f.life, 0, 1);
    if (f.life <= 0) { scene.remove(f.sp); floaters.splice(i, 1); }
  }

  // camera
  const focusY = (raft.boarded ? player.y + 2.2 : player.y + 1.8);
  const dist = camDist * (window.innerHeight > window.innerWidth ? 1.15 : 1);
  const cp = Math.cos(camPitch), sp2 = Math.sin(camPitch);
  const want = new THREE.Vector3(player.x + Math.sin(camYaw) * dist * cp, focusY + dist * sp2, player.z + Math.cos(camYaw) * dist * cp);
  // keep camera above terrain
  const th = terrainHeight(want.x, want.z) + 1.2; if (want.y < th) want.y = th;
  if (!camInit) { camPos.copy(want); camInit = true; }
  camPos.lerp(want, Math.min(1, dt * 5));
  camera.position.copy(camPos);
  camTarget.lerp(new THREE.Vector3(player.x, focusY, player.z), Math.min(1, dt * 8));
  camera.lookAt(camTarget);
  // sun follows player for shadows
  sun.position.set(player.x + 40, 70, player.z + 30); sun.target.position.set(player.x, 0, player.z);

  updateActionButton();
  updateRaftBtn();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  updateOccluders();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// debug/testing API
window.__island = {
  state: () => ({ res: { ...res }, built: { ...built }, player: { x: player.x, y: player.y, z: player.z, swimming: player.swimming, onTower: !!player.onTower, climbing: climb.active }, tower: { built: TWR.built, deckY: TWR.deckY, ladderX: TWR.ladderX, ladderZ: TWR.ladderZ }, raft: { built: raft.built, boarded: raft.boarded, x: raft.x, z: raft.z }, started }),
  teleport: (x, z) => { player.onTower = false; climb.active = false; player.x = x; player.z = z; player.y = groundAt(x, z); camInit = false; },
  give: (k, n) => { res[k] += n; updateHUD(); },
  nodes: () => nodes.map(n => ({ type: n.type, x: n.x, z: n.z, ready: n.ready })),
  chests: () => chests.map(c => ({ x: c.x, z: c.z, open: c.open })),
  target: () => nearestTarget(),
  action: doAction, build: tryBuild, raft: toggleRaft,
  setCam: (yaw) => { camYaw = yaw; },
  scene: () => scene,
  occ: () => ({ n: occluders.length, faded: occluders.filter(c => c.faded).map(c => [c.o.geometry.type, +c.r.toFixed(1), c.wp.toArray().map(v=>+v.toFixed(1)), +c.o.material.opacity.toFixed(2)]), cam: camera.position.toArray().map(v=>+v.toFixed(1)), tgt: camTarget.toArray().map(v=>+v.toFixed(1)) }),
  teleportOnDeck: (x, z) => { player.x = x; player.z = z; player.onTower = true; player.y = TWR.deckY; },
};
updateHUD();
})();
