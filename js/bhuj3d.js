import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------- DOM ----------
const $ = id => document.getElementById(id);
const wrap = $('quake-stage'), canvas = $('quake-canvas'), labelLayer = $('quake-labels');
const seis = $('seismo'), clockEl = $('quake-clock'), statusEl = $('quake-status'), countEl = $('quake-count');
const tourCap = $('quake-tour-cap');

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x2a1a0b, 38, 80);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
const HOME = { pos: new THREE.Vector3(17, 10, 23), target: new THREE.Vector3(0, -3.5, 0) };
camera.position.copy(HOME.pos);
const controls = new OrbitControls(camera, canvas);
controls.target.copy(HOME.target);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.62;
controls.minDistance = 8; controls.maxDistance = 48;

scene.add(new THREE.HemisphereLight(0xfff1d6, 0x3a2410, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 1.9);
sun.position.set(10, 18, 12); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 10, bottom: -10, near: 1, far: 60 });
scene.add(sun);

// ---------- crust block (x: south→north, y: depth, 1 unit = 2 km, z: west→east) ----------
const W = 12, D = 10, Z = 4.5;
const F_TOP = [1.0, -2.0], F_BOT = [-4.0, -10.0], SPLIT = 1.6;
const hanging = [[-W, 0], [SPLIT, 0], F_TOP, F_BOT, [-W, -D]];
const foot = [[SPLIT, 0], [W, 0], [W, -D], F_BOT, F_TOP];
const LAYERS = [[0, -1.0, 0xd9b27a], [-1.0, -4.0, 0xa8713b], [-4.0, -D, 0x664434]];

function clipBand(poly, top, bot) {
  const clip = (pts, inside, cross) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cross(a, b));
    }
    return out;
  };
  const at = y => (a, b) => { const t = (y - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y]; };
  return clip(clip(poly, q => q[1] <= top + 1e-9, at(top)), q => q[1] >= bot - 1e-9, at(bot));
}

// rock-strata texture so the cut face looks like real layers
function strataTexture(base) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d'); const col = new THREE.Color(base);
  g.fillStyle = '#' + col.getHexString(); g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    const y = Math.random() * 256, h = 1 + Math.random() * 5, l = (Math.random() - .5) * .16;
    const cc = col.clone().offsetHSL(0, 0, l);
    g.fillStyle = '#' + cc.getHexString(); g.globalAlpha = .55;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x / 40 + i) * 3);
    g.lineTo(256, y + h); g.lineTo(0, y + h); g.fill();
  }
  for (let i = 0; i < 900; i++) { g.globalAlpha = .18; g.fillStyle = Math.random() < .5 ? '#000' : '#fff'; g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blockGroup(poly) {
  const g = new THREE.Group();
  for (const [top, bot, col] of LAYERS) {
    const p = clipBand(poly, top, bot);
    if (p.length < 3) continue;
    const s = new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: Z * 2, bevelEnabled: false });
    geo.translate(0, 0, -Z);
    const tex = strataTexture(col); tex.repeat.set(0.12, 0.12);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    m.receiveShadow = true; g.add(m);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x2b1a0c, transparent: true, opacity: 0.3 })));
  }
  scene.add(g);
  return g;
}
const hangingWall = blockGroup(hanging);
const footWall = blockGroup(foot);

// ---------- fault, hypocentre, epicentre ----------
const fdx = F_TOP[0] - F_BOT[0], fdy = F_TOP[1] - F_BOT[1], flen = Math.hypot(fdx, fdy);
const SLIP_DIR = new THREE.Vector3(fdx / flen, fdy / flen, 0);
const tH = (-8.5 - F_TOP[1]) / (F_BOT[1] - F_TOP[1]);
const HYPO = new THREE.Vector3(F_TOP[0] + tH * (F_BOT[0] - F_TOP[0]), -8.5, 0);
const EPI = new THREE.Vector3(HYPO.x, 0, 0);

const faultMat = new THREE.MeshBasicMaterial({ color: 0xd1452b, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
const faultGeo = new THREE.BufferGeometry();
faultGeo.setAttribute('position', new THREE.Float32BufferAttribute([F_BOT[0], F_BOT[1], -Z - .01, F_TOP[0], F_TOP[1], -Z - .01, F_TOP[0], F_TOP[1], Z + .01, F_BOT[0], F_BOT[1], Z + .01], 3));
faultGeo.setIndex([0, 1, 2, 0, 2, 3]);
scene.add(new THREE.Mesh(faultGeo, faultMat));
const fglowMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 });
const fglows = [Z + 0.05, -Z - 0.05].map(z => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(flen, 0.22), fglowMat);
  m.position.set((F_TOP[0] + F_BOT[0]) / 2, (F_TOP[1] + F_BOT[1]) / 2, z); m.rotation.z = Math.atan2(fdy, fdx);
  scene.add(m); return m;
});
const hypo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe27a }));
hypo.position.set(HYPO.x, HYPO.y, Z + 0.06); scene.add(hypo);
const halo = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.7, 40), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: .5 }));
halo.position.copy(hypo.position); scene.add(halo);
const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(HYPO.x, -8.5, Z + .03), new THREE.Vector3(HYPO.x, 0, Z + .03)]),
  new THREE.LineDashedMaterial({ color: 0xffe27a, dashSize: .3, gapSize: .2 }));
drop.computeLineDistances(); scene.add(drop);

// ---------- plate arrows ----------
const arrowMat = new THREE.MeshStandardMaterial({ color: 0xe2a43a, emissive: 0x5a3500 });
const arrows = [[-3, Z - 1.5], [-7, Z - 1.5], [-5, -Z + 1.5]].map(([y, z]) => {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.2, 20), arrowMat); body.rotation.z = -Math.PI / 2; body.position.x = -1.2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 24), arrowMat); head.rotation.z = -Math.PI / 2; head.position.x = 1.1;
  g.add(body, head); g.position.set(-W - 2.6, y, z); scene.add(g); return g;
});

// ---------- terrain surfaces that ripple with surface waves ----------
function makeTerrain(x0, x1, parent) {
  const segX = Math.round((x1 - x0) * 7), segZ = 60;
  const geo = new THREE.PlaneGeometry(x1 - x0, Z * 2, segX, segZ);
  geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0.015, 0);
  const pos = geo.attributes.position, cols = [];
  const sand = new THREE.Color(0xd8b47c), salt = new THREE.Color(0xf1ece0), scrub = new THREE.Color(0x9c9a5a), dry = new THREE.Color(0xc29a5f);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = Math.sin(x * 1.7 + z * .9) * .5 + Math.sin(x * .6 - z * 1.9) * .5;
    let c = sand.clone().lerp(dry, (n + 1) / 4);
    if (x > 6.5) c.lerp(salt, Math.min(1, (x - 6.5) / 2.5));           // Rann salt flat to the north
    if (n > .55 && x < 6) c.lerp(scrub, .45);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  mesh.receiveShadow = true; parent.add(mesh);
  return { mesh, base: Float32Array.from(pos.array) };
}
const terrains = [makeTerrain(-W, SPLIT, hangingWall), makeTerrain(SPLIT, W, footWall)];

const epiMark = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 32), new THREE.MeshBasicMaterial({ color: 0xd1452b, side: THREE.DoubleSide }));
epiMark.rotation.x = -Math.PI / 2; epiMark.position.set(EPI.x, 0.06, Z - 0.7); hangingWall.add(epiMark);

// ---------- seismic waves (rings on both cut faces + ring on the surface) ----------
const clipPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.01), new THREE.Plane(new THREE.Vector3(0, 1, 0), D),
  new THREE.Plane(new THREE.Vector3(1, 0, 0), W), new THREE.Plane(new THREE.Vector3(-1, 0, 0), W)];
const circle = Array.from({ length: 129 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * Math.PI * 2), Math.sin(i / 128 * Math.PI * 2), 0));
function wave(color) {
  const g = new THREE.Group();
  for (const zz of [Z + 0.04, -Z - 0.04]) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, clippingPlanes: clipPlanes }));
    l.position.set(HYPO.x, HYPO.y, zz); g.add(l);
  }
  g.visible = false; scene.add(g); return g;
}
const pWaves = [wave(0xf4f1ea), wave(0xf4f1ea)], sWaves = [wave(0xffb347), wave(0xffb347)];

// ---------- buildings, trees ----------
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function windowTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#cfcac0'; g.fillRect(0, 0, 64, 128);
  for (let y = 6; y < 128; y += 16) for (let x = 6; x < 64; x += 14) { g.fillStyle = Math.random() < .3 ? '#f3d58a' : '#5d6470'; g.fillRect(x, y, 8, 9); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const winTex = windowTexture();
const buildings = [];
function addHouse(x, z) {
  const g = new THREE.Group();
  const w = .42 + rnd() * .25, h = .3 + rnd() * .15;
  const wallCol = new THREE.Color().setHSL(.08 + rnd() * .03, .35, .6 + rnd() * .12);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: wallCol, roughness: 1, flatShading: true }));
  body.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * .78, h * .8, 4), new THREE.MeshStandardMaterial({ color: 0x8a4b2a, roughness: 1, flatShading: true }));
  roof.position.y = h + h * .4; roof.rotation.y = Math.PI / 4;
  g.add(body, roof); return finish(g, x, z, 'house', .55);
}
function addFlat(x, z) {
  const g = new THREE.Group();
  const w = .55 + rnd() * .25, h = 1.2 + rnd() * 1.0;
  const tex = winTex.clone(); tex.needsUpdate = true; tex.repeat.set(1, h / 1.2);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), [mat, mat, new THREE.MeshStandardMaterial({ color: 0xbdb6aa }), mat, mat, mat]);
  body.position.y = h / 2; g.add(body); return finish(g, x, z, 'flat', .45);
}
function addBhunga(x, z) {
  const g = new THREE.Group();
  const r = .26, h = .3;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), new THREE.MeshStandardMaterial({ color: 0xece3d0, roughness: 1 }));
  body.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.25, .32, 18), new THREE.MeshStandardMaterial({ color: 0xb08a4e, roughness: 1 }));
  roof.position.y = h + .16; g.add(body, roof); return finish(g, x, z, 'bhunga', 1.6);
}
function finish(g, x, z, type, limit) {
  g.position.set(x, 0, z);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(g);
  const b = { g, x, z, type, limit, dist: Math.hypot(x - EPI.x, z), fallen: 0, tilt: rnd() - .5, dir: rnd() < .5 ? -1 : 1, onHanging: x < SPLIT, dusted: false };
  b.mats = []; g.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => { b.mats.push([m, m.color.clone()]); }); });
  buildings.push(b); return b;
}
const towns = [
  { name: 'Bhachau', x: EPI.x - .2, n: 18, spread: 2.0, flats: .12 },
  { name: 'Bhuj', x: -9, n: 16, spread: 1.7, flats: .25 },
  { name: 'Rapar', x: 4.8, n: 10, spread: 1.4, flats: .05 },
];
for (const t of towns) for (let i = 0; i < t.n; i++) {
  const x = THREE.MathUtils.clamp(t.x + (rnd() - .5) * t.spread * 2, -W + .5, W - .5);
  const z = (rnd() - .5) * (Z * 2 - 1.4);
  if (Math.abs(x - SPLIT) < .4) continue;
  rnd() < t.flats ? addFlat(x, z) : addHouse(x, z);
}
for (let i = 0; i < 5; i++) addBhunga(7.6 + rnd() * 1.6, (rnd() - .5) * 6);   // traditional round huts near the Rann
const trees = [];
for (let i = 0; i < 26; i++) {
  const x = -W + .5 + rnd() * (W * 2 - 1), z = (rnd() - .5) * (Z * 2 - .8);
  if (Math.abs(x - SPLIT) < .5 || x > 6.8) continue;
  const tr = new THREE.Mesh(new THREE.ConeGeometry(.16, .5, 6), new THREE.MeshStandardMaterial({ color: 0x6f7d3a, flatShading: true }));
  tr.position.set(x, .25, z); tr.castShadow = true; scene.add(tr);
  trees.push({ m: tr, x, z, onHanging: x < SPLIT });
}

// ---------- dust ----------
const DUST_N = 900;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(DUST_N * 3).fill(-999), dustVel = new Float32Array(DUST_N * 3), dustLife = new Float32Array(DUST_N);
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xcfb48a, size: .32, transparent: true, opacity: .55, depthWrite: false }));
scene.add(dust);
let dustI = 0;
function puff(x, y, z, n = 40) {
  for (let k = 0; k < n; k++) {
    const i = dustI++ % DUST_N;
    dustPos.set([x + (Math.random() - .5) * .4, y + Math.random() * .3, z + (Math.random() - .5) * .4], i * 3);
    dustVel.set([(Math.random() - .5) * .025, .012 + Math.random() * .025, (Math.random() - .5) * .025], i * 3);
    dustLife[i] = 1;
  }
}

// ---------- labels ----------
const labels = [
  ['Hypocentre: about 17 km deep', () => new THREE.Vector3(HYPO.x + .4, HYPO.y - .2, Z)],
  ['Epicentre near Chobari', () => new THREE.Vector3(EPI.x, .6, Z - .7)],
  ['Hidden ("blind") thrust fault', () => new THREE.Vector3(-1.6, -6, Z)],
  ['Indian Plate pushing north', () => new THREE.Vector3(-W - 4.5, -1.8, Z - 1.5)],
  ['Bhuj', () => new THREE.Vector3(-9, 2.2, 0)],
  ['Bhachau', () => new THREE.Vector3(EPI.x - .3, 2.2, 0)],
  ['Bhunga huts', () => new THREE.Vector3(8.4, 1, 0)],
  ['Rann of Kutch (salt flat)', () => new THREE.Vector3(10.5, .3, -2)],
  ['North', () => new THREE.Vector3(W + 1, 0, Z)],
  ['20 km deep', () => new THREE.Vector3(W, -D, Z)],
].map(([text, pos]) => { const el = document.createElement('div'); el.className = 'q-label'; el.textContent = text; labelLayer.appendChild(el); return { el, pos }; });
let showLabels = true;

// ---------- sound (rumble), off until asked ----------
let audio = null, soundOn = false;
function ensureAudio() {
  if (audio) return audio;
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
  const gain = ac.createGain(); gain.gain.value = 0;
  src.connect(lp).connect(gain).connect(ac.destination); src.start();
  audio = { ac, gain }; return audio;
}

// ---------- state ----------
let mode = 'weak', mag = 7.7, running = false, t0 = 0, simT = 0, DURATION = 11;
const trace = [];
const ampFactor = () => Math.pow(10, 0.5 * (mag - 7.7));
function setPressed(sel, attr, val) { document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', b.dataset[attr] === String(val))); }
function reset() {
  running = false; simT = 0; trace.length = 0;
  hangingWall.position.set(0, 0, 0); footWall.position.set(0, 0, 0);
  for (const t of terrains) { t.mesh.geometry.attributes.position.array.set(t.base); t.mesh.geometry.attributes.position.needsUpdate = true; t.mesh.geometry.computeVertexNormals(); }
  for (const b of buildings) {
    b.fallen = 0; b.dusted = false; b.g.position.set(b.x, 0, b.z); b.g.rotation.set(0, 0, 0); b.g.scale.set(1, 1, 1);
    b.mats.forEach(([m, c]) => m.color.copy(c));
  }
  for (const t of trees) { t.m.position.set(t.x, .25, t.z); t.m.rotation.set(0, 0, 0); }
  [...pWaves, ...sWaves].forEach(w => { w.visible = false; });
  dustLife.fill(0); dustPos.fill(-999); dustGeo.attributes.position.needsUpdate = true;
  fglowMat.color.set(0xff5a36); faultMat.opacity = .35;
  clockEl.textContent = '8:46:40 a.m.';
  countEl.textContent = `0 / ${buildings.length}`;
  statusEl.textContent = 'Choose the buildings and the magnitude, then start the earthquake.';
  drawSeismo();
}
function start() {
  reset(); running = true; t0 = performance.now(); DURATION = 6 + 5 * Math.min(1, ampFactor() * 1.2);
  statusEl.textContent = `Magnitude ${mag}: the fault is slipping…`;
  if (soundOn) ensureAudio().ac.resume();
}
$('quake-start').onclick = start;
$('quake-reset').onclick = () => { reset(); flyTo(HOME, 1.2); };
document.querySelectorAll('[data-qmode]').forEach(b => b.onclick = () => { mode = b.dataset.qmode; setPressed('[data-qmode]', 'qmode', mode); reset(); });
document.querySelectorAll('[data-mag]').forEach(b => b.onclick = () => { mag = +b.dataset.mag; setPressed('[data-mag]', 'mag', b.dataset.mag); reset(); });
$('quake-labels-btn').onclick = e => { showLabels = !showLabels; e.target.setAttribute('aria-pressed', showLabels); };
$('quake-sound').onclick = e => { soundOn = !soundOn; e.target.setAttribute('aria-pressed', soundOn); e.target.textContent = soundOn ? 'Sound on' : 'Sound off'; if (soundOn) ensureAudio().ac.resume(); else if (audio) audio.gain.gain.value = 0; };

// ---------- guided tour ----------
let fly = null;
function flyTo(shot, secs) { fly = { from: { p: camera.position.clone(), t: controls.target.clone() }, to: shot, t0: performance.now(), d: secs * 1000 }; }
const TOUR = [
  { pos: new THREE.Vector3(-28, 4, 14), target: new THREE.Vector3(-12, -4, 0), cap: 'The Indian Plate is pushing north into Eurasia, about 4–5 cm every year. This squeezes the crust under Kutch.' },
  { pos: new THREE.Vector3(-2, -7, 14), target: new THREE.Vector3(HYPO.x, HYPO.y + 1, 0), cap: 'Stress builds up on an old, hidden fault. About 17 km down, at the hypocentre, the rock suddenly breaks.' },
  { pos: new THREE.Vector3(-4, 6, 13), target: new THREE.Vector3(EPI.x, 0, 0), cap: 'The point on the surface right above it is the epicentre, near the village of Chobari. Bhachau and Bhuj are nearby.' },
  { pos: HOME.pos.clone(), target: HOME.target.clone(), cap: 'Now watch the earthquake: waves race out from the hypocentre and shake the towns for about 85 seconds.', start: true },
];
let tourIdx = -1, tourTimer = 0;
function nextTour() {
  tourIdx++;
  if (tourIdx >= TOUR.length) { tourIdx = -1; tourCap.hidden = true; return; }
  const s = TOUR[tourIdx]; flyTo(s, 2.2); tourCap.hidden = false; tourCap.textContent = s.cap;
  clearTimeout(tourTimer);
  tourTimer = setTimeout(() => { if (s.start) { start(); setTimeout(() => { tourCap.hidden = true; tourIdx = -1; }, 4000); } else nextTour(); }, 5200);
}
$('quake-tour').onclick = () => { reset(); tourIdx = -1; nextTour(); };

// ---------- seismograph ----------
function drawSeismo() {
  const c = seis, g = c.getContext('2d'); const w = c.width = c.clientWidth * devicePixelRatio, h = c.height = c.clientHeight * devicePixelRatio;
  g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  g.strokeStyle = '#ffb347'; g.lineWidth = 1.5 * devicePixelRatio; g.beginPath();
  const n = Math.max(1, DURATION * 60);
  trace.forEach((v, i) => { const x = i / n * w, y = h / 2 + v * h * .45; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
}

function resize() { const w = wrap.clientWidth, h = wrap.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(wrap); resize();

// ground height from surface (Rayleigh) waves
const VS = 5.2, VR = 4.6;
function groundH(x, z, T, A) {
  const r = Math.hypot(x - EPI.x, z), front = (T - 1.6) * VR;
  if (r > front || T <= 1.6) return 0;
  const behind = front - r;
  return A * Math.sin(r * 2.2 - T * 11) * Math.exp(-behind / 9) * Math.min(1, behind * 2) / (1 + r * .12);
}

const tmp = new THREE.Vector3(), camOff = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  // camera flight
  if (fly) {
    const k = Math.min(1, (now - fly.t0) / fly.d), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(fly.from.p, fly.to.pos, e); controls.target.lerpVectors(fly.from.t, fly.to.target, e);
    if (k >= 1) fly = null;
  }
  halo.scale.setScalar(1 + .25 * Math.sin(now / 300)); halo.material.opacity = .35 + .2 * Math.sin(now / 300);
  if (running) simT = (now - t0) / 1000;
  const T = simT, active = running && T < DURATION, A = ampFactor();
  let amp = 0;
  if (running) {
    fglowMat.color.setHSL(0.04, 1, active ? 0.5 + 0.25 * Math.sin(T * 14) : 0.45);
    faultMat.opacity = active ? .7 : .35;
    const slip = 0.45 * Math.min(1, T / 3) * Math.min(1, A * 1.5);
    const shake = active ? Math.exp(-T / 5) * 0.1 * A : 0;
    hangingWall.position.copy(SLIP_DIR).multiplyScalar(slip).add(tmp.set((Math.random() - .5) * shake, (Math.random() - .5) * shake, 0));
    footWall.position.set((Math.random() - .5) * shake * .5, (Math.random() - .5) * shake * .5, 0);
    const setW = (w, r, a) => { w.visible = r > 0 && r < 30; w.children.forEach(c => { c.scale.setScalar(Math.max(r, .01)); c.material.opacity = a * (1 - r / 30); }); };
    pWaves.forEach((w, i) => setW(w, (T - i * 1.4) * 9, .9));
    sWaves.forEach((w, i) => setW(w, (T - i * 1.4) * VS, 1));
    // terrain ripple
    const HA = .22 * A;
    for (const t of terrains) {
      const p = t.mesh.geometry.attributes.position, b = t.base;
      for (let i = 0; i < p.count; i++) p.array[i * 3 + 1] = b[i * 3 + 1] + (active || T < DURATION + 2 ? groundH(b[i * 3], b[i * 3 + 2], T, HA) : 0);
      p.needsUpdate = true; t.mesh.geometry.computeVertexNormals();
    }
    for (const b of buildings) {
      const d3 = Math.hypot(b.x - HYPO.x, 8.5, b.z);
      const arrived = T * VS > d3;
      const local = arrived && active ? Math.exp(-(T - d3 / VS) / 4) * 1.6 * A / (1 + b.dist * 0.16) : 0;
      amp = Math.max(amp, local);
      const wall = b.onHanging ? hangingWall.position : footWall.position;
      const gh = groundH(b.x, b.z, T, .22 * A);
      b.g.position.set(b.x + (b.onHanging ? wall.x : 0) + (Math.random() - .5) * local * .22, wall.y + gh, b.z + (Math.random() - .5) * local * .14);
      const limit = mode === 'safe' ? 99 : b.limit;
      if (local > limit && b.fallen === 0) b.fallen = 0.0001;
      if (b.fallen > 0) {
        b.fallen = Math.min(1, b.fallen + 0.03);
        const f = b.fallen;
        b.g.scale.y = 1 - (b.type === 'flat' ? .8 : .7) * f;
        b.g.rotation.z = b.dir * f * (b.type === 'flat' ? .7 : .45) + b.tilt * f * .3;
        b.g.rotation.x = b.tilt * f * .45;
        b.mats.forEach(([m]) => m.color.lerp(new THREE.Color(0x6b5643), .03));
        if (!b.dusted) { b.dusted = true; puff(b.g.position.x, b.g.position.y + .2, b.z, b.type === 'flat' ? 90 : 45); }
      } else {
        b.g.rotation.z = Math.sin(now / 55 + b.x) * local * (mode === 'safe' ? .06 : .03);
      }
    }
    for (const t of trees) {
      const wall = t.onHanging ? hangingWall.position : footWall.position;
      t.m.position.y = .25 + wall.y + groundH(t.x, t.z, T, .22 * A); t.m.rotation.z = Math.sin(now / 70 + t.x) * amp * .15;
    }
    if (active) { trace.push(((Math.random() - .5) * 2) * Math.min(1, amp * 0.9 + (T < 1.2 ? T * .1 * A : 0))); drawSeismo(); }
    const s = 40 + Math.min(85, Math.round(T / DURATION * 85));
    clockEl.textContent = `8:${46 + Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} a.m.`;
    const fallen = buildings.filter(b => b.fallen > 0).length;
    countEl.textContent = `${fallen} / ${buildings.length}`;
    if (!active && running) {
      statusEl.textContent = mode === 'safe'
        ? `Magnitude ${mag}: no buildings collapsed. Earthquake-resistant buildings bend and shake but stay standing.`
        : fallen === 0 ? `Magnitude ${mag}: the ground shook, but the shaking was too weak to bring buildings down.`
        : `Magnitude ${mag}: ${fallen} of ${buildings.length} buildings collapsed. Most were heavy stone houses or badly built flats. The round bhunga huts survived.`;
    }
    if (audio) audio.gain.gain.value = soundOn ? Math.min(1.4, amp * 1.1) : 0;
  }
  // dust
  let live = 0;
  for (let i = 0; i < DUST_N; i++) {
    if (dustLife[i] <= 0) continue; live++;
    dustLife[i] -= .006; for (let k = 0; k < 3; k++) dustPos[i * 3 + k] += dustVel[i * 3 + k];
    dustVel[i * 3 + 1] *= .985;
    if (dustLife[i] <= 0) dustPos[i * 3 + 1] = -999;
  }
  if (live) dustGeo.attributes.position.needsUpdate = true;

  controls.enabled = !fly;
  if (!fly) controls.update();
  // camera shake on top of the controlled position
  const cs = running && simT < DURATION ? amp * .06 : 0;
  camOff.set((Math.random() - .5) * cs, (Math.random() - .5) * cs, (Math.random() - .5) * cs);
  camera.position.add(camOff); camera.lookAt(controls.target);
  renderer.render(scene, camera);
  camera.position.sub(camOff);

  const r = canvas.getBoundingClientRect();
  for (const l of labels) {
    tmp.copy(l.pos()).project(camera);
    l.el.style.transform = `translate(${(tmp.x * .5 + .5) * r.width}px, ${(-tmp.y * .5 + .5) * r.height}px)`;
    l.el.style.opacity = showLabels && tmp.z < 1 ? 1 : 0;
  }
}
reset();
requestAnimationFrame(frame);
if (window.__quakeWanted) start();
