import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const wrap = document.getElementById('quake-stage');
const canvas = document.getElementById('quake-canvas');
const labelLayer = document.getElementById('quake-labels');
const seis = document.getElementById('seismo');
const clockEl = document.getElementById('quake-clock');
const statusEl = document.getElementById('quake-status');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
camera.position.set(16, 9, 22);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, -4, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.62;
controls.minDistance = 12; controls.maxDistance = 45;

scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a2410, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(8, 14, 10); scene.add(sun);

// ---- crust block: x = south(-) to north(+), y = depth (1 unit = 2 km), z = west-east
const W = 12, D = 10, Z = 4.5;
const F_TOP = [1.0, -2.0], F_BOT = [-4.0, -10.0];
const hanging = [[-W, 0], [1.6, 0], F_TOP, F_BOT, [-W, -D]];
const foot = [[1.6, 0], [W, 0], [W, -D], F_BOT, F_TOP];
const LAYERS = [[0, -1.0, 0xe2bf86], [-1.0, -4.0, 0xb3793f], [-4.0, -D, 0x6e4a37]];

function clipBand(poly, top, bot) {
  const clip = (pts, inside, cross) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cross(a, b));
    }
    return out;
  };
  const at = (y) => (a, b) => { const t = (y - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y]; };
  let p = clip(poly, q => q[1] <= top + 1e-9, at(top));
  p = clip(p, q => q[1] >= bot - 1e-9, at(bot));
  return p;
}
function blockGroup(poly) {
  const g = new THREE.Group();
  for (const [top, bot, col] of LAYERS) {
    const p = clipBand(poly, top, bot);
    if (p.length < 3) continue;
    const s = new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: Z * 2, bevelEnabled: false });
    geo.translate(0, 0, -Z);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, flatShading: true }));
    g.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x2b1a0c, transparent: true, opacity: 0.35 }));
    g.add(e);
  }
  scene.add(g);
  return g;
}
const hangingWall = blockGroup(hanging);
const footWall = blockGroup(foot);

// fault plane
const fdx = F_TOP[0] - F_BOT[0], fdy = F_TOP[1] - F_BOT[1], flen = Math.hypot(fdx, fdy);
const faultMat = new THREE.MeshBasicMaterial({ color: 0xd1452b, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
const faultGeo = new THREE.BufferGeometry();
faultGeo.setAttribute('position', new THREE.Float32BufferAttribute(
  [F_BOT[0], F_BOT[1], -Z - .01, F_TOP[0], F_TOP[1], -Z - .01, F_TOP[0], F_TOP[1], Z + .01, F_BOT[0], F_BOT[1], Z + .01], 3));
faultGeo.setIndex([0, 1, 2, 0, 2, 3]);
const fault = new THREE.Mesh(faultGeo, faultMat);
scene.add(fault);
const fglow = new THREE.Mesh(new THREE.PlaneGeometry(flen, 0.22), new THREE.MeshBasicMaterial({ color: 0xff5a36 }));
fglow.position.set((F_TOP[0] + F_BOT[0]) / 2, (F_TOP[1] + F_BOT[1]) / 2, Z + 0.05); fglow.rotation.z = Math.atan2(F_TOP[1] - F_BOT[1], F_TOP[0] - F_BOT[0]);
scene.add(fglow); const fglowBack = fglow.clone(); fglowBack.position.z = -Z - 0.05; scene.add(fglowBack);
const SLIP_DIR = new THREE.Vector3(fdx / flen, fdy / flen, 0);
const tHypo = (-8.5 - F_TOP[1]) / (F_BOT[1] - F_TOP[1]);
const HYPO = new THREE.Vector3(F_TOP[0] + tHypo * (F_BOT[0] - F_TOP[0]), -8.5, 0);
const EPI = new THREE.Vector3(HYPO.x, 0, 0);

const hypo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe27a }));
hypo.position.set(HYPO.x, HYPO.y, Z + 0.06); scene.add(hypo);
const epiMark = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 32), new THREE.MeshBasicMaterial({ color: 0xd1452b, side: THREE.DoubleSide }));
epiMark.rotation.x = -Math.PI / 2; epiMark.position.set(EPI.x, 0.03, Z - 0.7); scene.add(epiMark);
const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(HYPO.x, -8.5, Z + .03), new THREE.Vector3(HYPO.x, 0, Z + .03)]),
  new THREE.LineDashedMaterial({ color: 0xffe27a, dashSize: .3, gapSize: .2 }));
drop.computeLineDistances(); scene.add(drop);

// plate-push arrows (Indian Plate moving north)
const arrowMat = new THREE.MeshStandardMaterial({ color: 0xe2a43a, emissive: 0x5a3500 });
function arrow(y, z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.2, 20), arrowMat); body.rotation.z = -Math.PI / 2; body.position.x = -1.2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 24), arrowMat); head.rotation.z = -Math.PI / 2; head.position.x = 1.1;
  g.add(body, head); g.position.set(-W - 2.6, y, z); scene.add(g); return g;
}
const arrows = [arrow(-3, Z - 1.5), arrow(-7, Z - 1.5), arrow(-5, -Z + 1.5)];

// waves, clipped to the block
const clipPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.01), new THREE.Plane(new THREE.Vector3(0, 1, 0), D),
  new THREE.Plane(new THREE.Vector3(1, 0, 0), W), new THREE.Plane(new THREE.Vector3(-1, 0, 0), W),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), Z + .05), new THREE.Plane(new THREE.Vector3(0, 0, -1), Z + .05)];
const circlePts = Array.from({ length: 129 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * Math.PI * 2), Math.sin(i / 128 * Math.PI * 2), 0));
function wave(color) {
  const g = new THREE.Group();
  for (const zz of [Z + 0.04, -Z - 0.04]) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circlePts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, clippingPlanes: clipPlanes, linewidth: 2 }));
    l.position.set(HYPO.x, HYPO.y, zz); g.add(l);
  }
  const top = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circlePts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0 }));
  top.rotation.x = -Math.PI / 2; top.position.set(HYPO.x, 0.04, 0); top.userData.surface = true; g.add(top);
  g.visible = false; scene.add(g); return g;
}
const pWaves = [wave(0xf4f1ea), wave(0xf4f1ea)], sWaves = [wave(0xffb347), wave(0xffb347)];

// buildings
const buildings = [];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const stoneMat = () => new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.09, 0.45, 0.62 + rnd() * 0.1), roughness: 1, flatShading: true });
const towns = [{ x: EPI.x - 0.5, n: 16, spread: 2.2 }, { x: -9, n: 12, spread: 1.6 }, { x: 7.5, n: 10, spread: 2.0 }];
for (const t of towns) for (let i = 0; i < t.n; i++) {
  const tall = rnd() < 0.18;
  const w = 0.45 + rnd() * 0.3, h = tall ? 1.4 + rnd() * 0.8 : 0.35 + rnd() * 0.25;
  const geo = new THREE.BoxGeometry(w, h, w); geo.translate(0, h / 2, 0);
  const mesh = new THREE.Mesh(geo, tall ? new THREE.MeshStandardMaterial({ color: 0xc9c4bb, roughness: .9, flatShading: true }) : stoneMat());
  const x = THREE.MathUtils.clamp(t.x + (rnd() - .5) * t.spread * 2, -W + .5, W - .5), z = (rnd() - .5) * (Z * 2 - 1.2);
  mesh.position.set(x, 0, z);
  scene.add(mesh);
  const dist = Math.hypot(x - EPI.x, z);
  buildings.push({ mesh, x, z, tall, base: mesh.position.clone(), dist, fallen: 0, tilt: (rnd() - .5), dir: rnd() < .5 ? -1 : 1, onHanging: x < 1.6 });
}

// labels
const labels = [
  ['Hypocentre: about 17 km deep', () => new THREE.Vector3(HYPO.x + 0.4, HYPO.y - 0.2, Z)],
  ['Epicentre near Chobari', () => new THREE.Vector3(EPI.x, 0.4, Z - 0.7)],
  ['Hidden ("blind") thrust fault', () => new THREE.Vector3(-1.6, -6, Z)],
  ['Indian Plate pushing north', () => new THREE.Vector3(-W - 4.5, -1.8, Z - 1.5)],
  ['P waves (white) and S waves (orange)', () => new THREE.Vector3(5, -9.3, Z)],
  ['Bhuj', () => new THREE.Vector3(-9, 1.2, 0)],
  ['Bhachau', () => new THREE.Vector3(EPI.x - .5, 1.3, 0)],
  ['North', () => new THREE.Vector3(W + 1, 0, Z)],
  ['20 km deep', () => new THREE.Vector3(W, -D, Z)],
].map(([text, pos]) => { const el = document.createElement('div'); el.className = 'q-label'; el.textContent = text; labelLayer.appendChild(el); return { el, pos }; });

// state
let mode = 'weak', running = false, t0 = 0, simT = 0; const DURATION = 11; // seconds of animation ≈ 85 s of shaking
const trace = [];
function setMode(m) { mode = m; document.querySelectorAll('[data-qmode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.qmode === m)); reset(); }
function reset() {
  running = false; simT = 0; trace.length = 0;
  hangingWall.position.set(0, 0, 0); footWall.position.set(0, 0, 0);
  for (const b of buildings) { b.fallen = 0; b.mesh.position.copy(b.base); b.mesh.rotation.set(0, 0, 0); b.mesh.scale.set(1, 1, 1); }
  [...pWaves, ...sWaves].forEach(w => { w.visible = false; });
  faultMat.opacity = .55; faultMat.color.set(0xd1452b);
  clockEl.textContent = '8:46:40 a.m.'; statusEl.textContent = 'Press start to make the fault slip.';
  drawSeismo();
}
function start() { reset(); running = true; t0 = performance.now(); statusEl.textContent = 'The fault is slipping…'; }
document.getElementById('quake-start').onclick = start;
document.getElementById('quake-reset').onclick = reset;
document.querySelectorAll('[data-qmode]').forEach(b => b.onclick = () => setMode(b.dataset.qmode));

function drawSeismo() {
  const c = seis, g = c.getContext('2d'); const w = c.width = c.clientWidth * devicePixelRatio, h = c.height = c.clientHeight * devicePixelRatio;
  g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  g.strokeStyle = '#ffb347'; g.lineWidth = 1.5 * devicePixelRatio; g.beginPath();
  trace.forEach((v, i) => { const x = i / (DURATION * 60) * w, y = h / 2 + v * h * .45; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
}

function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap); resize();

const tmp = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  if (running) simT = (now - t0) / 1000;
  const T = simT, active = running && T < DURATION;
  // rupture + slip
  const rupture = THREE.MathUtils.clamp(T / 3, 0, 1);
  if (running) {
    faultMat.color.setHSL(0.03, 0.85, 0.45 + 0.2 * Math.sin(T * 12) * (active ? 1 : 0));
    faultMat.opacity = 0.55 + 0.35 * (active ? 1 : 0);
    fglow.material.color.setHSL(0.04, 1, active ? 0.5 + 0.25 * Math.sin(T * 14) : 0.45);
    const slip = 0.45 * rupture;
    const shake = active ? Math.exp(-T / 5) * 0.12 : 0;
    hangingWall.position.copy(SLIP_DIR).multiplyScalar(slip).add(tmp.set((Math.random() - .5) * shake, (Math.random() - .5) * shake, 0));
    footWall.position.set((Math.random() - .5) * shake * .5, (Math.random() - .5) * shake * .5, 0);
    // waves
    const vp = 9, vs = 5.2;
    const setW = (w, r, a) => {
      w.visible = r > 0 && r < 30;
      w.children.forEach(c => {
        if (c.userData.surface) { const rs = r > 8.5 ? Math.sqrt(r * r - 72.25) : 0; c.scale.setScalar(Math.max(rs, .01)); c.material.opacity = rs > 0 ? a * (1 - r / 30) : 0; }
        else { c.scale.setScalar(Math.max(r, .01)); c.material.opacity = a * (1 - r / 30); }
      });
    };
    pWaves.forEach((w, i) => setW(w, (T - i * 1.4) * vp, .9));
    sWaves.forEach((w, i) => setW(w, (T - i * 1.4) * vs, 1));
    // buildings
    let amp = 0;
    for (const b of buildings) {
      const d3 = Math.hypot(b.x - HYPO.x, 8.5, b.z);
      const arrived = T * vs > d3;
      const local = arrived && active ? Math.exp(-(T - d3 / vs) / 4) * 1.6 / (1 + b.dist * 0.18) : 0;
      amp = Math.max(amp, local);
      const lift = b.onHanging ? hangingWall.position.y : footWall.position.y;
      const sx = (Math.random() - .5) * local * .25;
      b.mesh.position.set(b.base.x + sx + (b.onHanging ? hangingWall.position.x : 0), lift, b.base.z + (Math.random() - .5) * local * .15);
      const weakLimit = b.tall ? 0.45 : 0.55;
      if (mode === 'weak' && local > weakLimit && b.fallen === 0) b.fallen = 0.0001;
      if (b.fallen > 0) {
        b.fallen = Math.min(1, b.fallen + 0.025);
        const f = b.fallen;
        b.mesh.scale.y = 1 - 0.75 * f;
        b.mesh.rotation.z = b.dir * f * (b.tall ? 0.9 : 0.5) + b.tilt * f * .3;
        b.mesh.rotation.x = b.tilt * f * .5;
        b.mesh.material.color.lerp(new THREE.Color(0x5b4636), 0.02);
      } else if (mode === 'safe') {
        b.mesh.rotation.z = Math.sin(now / 60 + b.x) * local * 0.05;
      }
    }
    if (active) { trace.push(((Math.random() - .5) * 2) * Math.min(1, amp * 0.9 + (T < 1.2 ? T * .1 : 0))); drawSeismo(); }
    const secs = Math.min(85, Math.round(T / DURATION * 85));
    const s = 40 + secs; clockEl.textContent = `8:${46 + Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} a.m.`;
    if (!active && running) {
      const fallen = buildings.filter(b => b.fallen > 0).length;
      statusEl.textContent = mode === 'weak'
        ? `${fallen} of ${buildings.length} buildings collapsed. Most were unreinforced stone or badly built concrete.`
        : `No buildings collapsed. Earthquake-resistant buildings bend and shake, but stay standing.`;
    }
  }
  controls.update();
  renderer.render(scene, camera);
  // labels
  const r = canvas.getBoundingClientRect();
  for (const l of labels) {
    tmp.copy(l.pos()).project(camera);
    const vis = tmp.z < 1;
    l.el.style.transform = `translate(${(tmp.x * .5 + .5) * r.width}px, ${(-tmp.y * .5 + .5) * r.height}px)`;
    l.el.style.opacity = vis ? 1 : 0;
  }
}
reset();
requestAnimationFrame(frame);
if (window.__quakeWanted) start();
