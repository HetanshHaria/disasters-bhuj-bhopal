// Bhopal gas leak – night timeline simulation (schematic, not to scale)
const cv = document.getElementById('gas-canvas');
const ctx = cv.getContext('2d');
const slider = document.getElementById('gas-time');
const playBtn = document.getElementById('gas-play');
const clock = document.getElementById('gas-clock');
const eventEl = document.getElementById('gas-event');
const released = document.getElementById('gas-released');
const tankLevel = document.getElementById('tank-level');
const tempG = document.getElementById('g-temp'), presG = document.getElementById('g-pres');
const tempV = document.getElementById('v-temp'), presV = document.getElementById('v-pres');
const valve = document.getElementById('tank-valve');
const plume = document.getElementById('tank-plume');
const waterDrop = document.getElementById('tank-water');

// time in minutes after 21:30 on 2 Dec; range 0..330 (to 03:00)
const T0 = 21 * 60 + 30, TMAX = 330;
const m = (hh, mm) => (hh < 12 ? hh + 24 : hh) * 60 + mm - T0;
const EVENTS = [
  [m(21, 30), 'About 9:30 p.m. Workers wash out pipes near Tank E610. Water gets into the tank, which holds about 42 tonnes of methyl isocyanate (MIC). (How the water got in is still disputed.)'],
  [m(23, 0), '11:00 p.m. Pressure in the tank starts to rise. The refrigeration unit that should keep MIC cold has been switched off for months.'],
  [m(23, 45), '11:45 p.m. Workers notice their eyes burning and find a small leak. They plan to deal with it after their tea break.'],
  [m(0, 15), '12:15 a.m. The tank rumbles; its temperature and pressure climb fast. The water–MIC reaction is now out of control.'],
  [m(0, 40), '12:40 a.m. The relief valve bursts open. The vent gas scrubber is off, the flare tower is disconnected and the water curtain cannot reach high enough. Gas pours out.'],
  [m(1, 0), 'About 1:00 a.m. A cold, heavy cloud of MIC rolls south-east over the crowded settlements next to the plant. Most people are asleep. The public siren sounds late and only briefly.'],
  [m(1, 20), 'At Bhopal railway station, deputy station master Ghulam Dastagir sends a crowded train out early and has incoming trains stopped, saving many lives.'],
  [m(1, 45), 'Thousands wake up choking and run, often in the same direction as the gas. Hamidia Hospital is overwhelmed and doctors do not know what the gas is.'],
  [m(2, 0), 'About 2:00 a.m. The leak stops. Roughly 40 tonnes of MIC have escaped in about two hours.'],
  [m(2, 45), 'By morning the cloud has covered an estimated 20–50 km². Thousands are dead; hundreds of thousands are injured.'],
];
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
function tankState(t) {
  // approximate values from accident accounts (UK HSE, Broughton 2005)
  let temp = 15, pres = 2;
  if (t > m(23, 0)) { temp = lerp(15, 25, (t - m(23, 0)) / 75); pres = lerp(2, 10, (t - m(23, 0)) / 75); }
  if (t > m(0, 15)) { temp = lerp(25, 200, (t - m(0, 15)) / 25); pres = lerp(10, 55, (t - m(0, 15)) / 25); }
  if (t > m(0, 40)) { temp = lerp(200, 120, (t - m(0, 40)) / 80); pres = lerp(55, 5, (t - m(0, 40)) / 80); }
  const leak = t < m(0, 40) ? (t > m(23, 45) ? 0.2 : 0) : t < m(2, 0) ? 1 : 0;
  const tonnes = t < m(0, 40) ? 0 : lerp(0, 40, (t - m(0, 40)) / (m(2, 0) - m(0, 40)));
  return { temp, pres, leak, tonnes };
}

// map layout in 0..1 units
const PLANT = { x: .50, y: .20 };
const WIND = { x: .62, y: .78 }; // towards south-east
const places = [
  { n: 'Union Carbide plant', x: PLANT.x, y: PLANT.y, k: 'plant' },
  { n: 'Railway station', x: .60, y: .44, k: 'sq' },
  { n: 'Hamidia Hospital', x: .42, y: .50, k: 'h' },
  { n: 'Old city', x: .62, y: .62, k: 't' },
  { n: 'Crowded settlements', x: .53, y: .28, k: 't' },
  { n: 'Chola', x: .64, y: .30, k: 't' },
];
const LAKES = [
  [[.04, .45], [.12, .38], [.25, .40], [.33, .48], [.30, .58], [.18, .62], [.07, .58]],
  [[.35, .60], [.42, .58], [.45, .64], [.38, .67]],
];

// deterministic particle simulation
function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const DT = 1.5; // minutes per step
function simulate(t) {
  const r = rng(42); const ps = [];
  for (let tt = 0; tt <= t; tt += DT) {
    const st = tankState(tt);
    const n = Math.round(st.leak * 6);
    for (let i = 0; i < n; i++) ps.push({ x: PLANT.x + (r() - .5) * .02, y: PLANT.y + (r() - .5) * .02, born: tt, sx: (r() - .5), sy: (r() - .5) });
    for (const p of ps) {
      const age = tt - p.born;
      const spd = .0042;
      p.x += WIND.x * spd + p.sx * .0035 + (r() - .5) * .002;
      p.y += WIND.y * spd + p.sy * .003 + (r() - .5) * .002;
      p.age = age;
    }
  }
  return ps;
}

let W = 0, H = 0;
function size() { const r = cv.getBoundingClientRect(); W = cv.width = r.width * devicePixelRatio; H = cv.height = r.height * devicePixelRatio; draw(+slider.value); }
new ResizeObserver(size).observe(cv);

function draw(t) {
  ctx.clearRect(0, 0, W, H);
  const X = x => x * W, Y = y => y * H, S = devicePixelRatio;
  ctx.fillStyle = '#121626'; ctx.fillRect(0, 0, W, H);
  // streets grid hint
  ctx.strokeStyle = 'rgba(184,172,214,.07)'; ctx.lineWidth = S;
  for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.moveTo(X(i / 18), 0); ctx.lineTo(X(i / 18 + .1), H); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, Y(i / 18)); ctx.lineTo(W, Y(i / 18 - .05)); ctx.stroke(); }
  // lakes
  ctx.fillStyle = '#1d3150';
  for (const L of LAKES) { ctx.beginPath(); L.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = 'rgba(184,172,214,.55)'; ctx.font = `italic ${12 * S}px "Crimson Text", serif`;
  ctx.fillText('Upper Lake', X(.12), Y(.51)); ctx.fillText('Lower Lake', X(.33), Y(.72));
  // railway line
  ctx.strokeStyle = 'rgba(244,241,234,.35)'; ctx.setLineDash([6 * S, 4 * S]); ctx.lineWidth = 2 * S;
  ctx.beginPath(); ctx.moveTo(X(.25), Y(.0)); ctx.lineTo(X(.60), Y(.44)); ctx.lineTo(X(1), Y(.62)); ctx.stroke(); ctx.setLineDash([]);
  // crowded settlements (small houses)
  const rr = rng(9); ctx.fillStyle = '#3a3552';
  for (let i = 0; i < 520; i++) {
    const a = rr() * Math.PI * 2, d = .06 + rr() * .55;
    const x = PLANT.x + Math.cos(a) * d * .8, y = PLANT.y + .18 + Math.sin(a) * d * .55;
    if (x < .02 || x > .98 || y < .04 || y > .98) continue;
    if ((x < .34 && y > .36 && y < .64) || (x > .34 && x < .47 && y > .56 && y < .69)) continue;
    ctx.fillRect(X(x), Y(y), 4 * S, 3 * S);
  }
  // gas
  const ps = simulate(t);
  ctx.globalCompositeOperation = 'screen';
  for (const p of ps) {
    const age = t - p.born, rad = (10 + age * .7) * S, a = Math.max(0, .05 - age * .00018);
    if (a <= 0) continue;
    const g = ctx.createRadialGradient(X(p.x), Y(p.y), 0, X(p.x), Y(p.y), rad);
    g.addColorStop(0, `rgba(214,226,190,${a})`); g.addColorStop(1, 'rgba(214,226,190,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), rad, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  // places
  for (const p of places) {
    ctx.fillStyle = p.k === 'plant' ? '#e2a43a' : p.k === 'h' ? '#e06a5a' : '#f4f1ea';
    if (p.k === 'plant') ctx.fillRect(X(p.x) - 9 * S, Y(p.y) - 7 * S, 18 * S, 14 * S);
    else if (p.k === 'sq') ctx.fillRect(X(p.x) - 5 * S, Y(p.y) - 5 * S, 10 * S, 10 * S);
    else { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), (p.k === 'h' ? 6 : 3.5) * S, 0, 7); ctx.fill(); }
    ctx.font = `${(p.k === 'plant' ? 13 : 11.5) * S}px "Fira Sans", sans-serif`; ctx.fillStyle = '#f4f1ea';
    ctx.fillText(p.n, X(p.x) + 12 * S, Y(p.y) + 4 * S);
  }
  // wind + north
  ctx.strokeStyle = '#b8acd6'; ctx.fillStyle = '#b8acd6'; ctx.lineWidth = 2 * S;
  const wx = X(.80), wy = Y(.08);
  ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + WIND.x * 50 * S, wy + WIND.y * 50 * S); ctx.stroke();
  ctx.font = `${11 * S}px "Fira Sans", sans-serif`; ctx.fillText('Light wind blowing', wx - 30 * S, wy - 8 * S); ctx.fillText('to the south-east', wx + 6 * S, wy + 62 * S);
  ctx.fillStyle = '#f4f1ea'; ctx.font = `bold ${14 * S}px "Fira Sans", sans-serif`; ctx.fillText('N', X(.95), Y(.07)); ctx.beginPath(); ctx.moveTo(X(.95) + 5 * S, Y(.08)); ctx.lineTo(X(.95) + 5 * S, Y(.16)); ctx.strokeStyle = '#f4f1ea'; ctx.stroke();
  ctx.fillStyle = 'rgba(244,241,234,.5)'; ctx.font = `italic ${11 * S}px "Fira Sans", sans-serif`; ctx.fillText('Sketch map, not to scale', X(.02), Y(.97));
}

function fmt(t) { const mins = T0 + t; const h = Math.floor(mins / 60) % 24, mm = Math.floor(mins % 60); const ap = h >= 12 ? 'p.m.' : 'a.m.'; return `${(h % 12) || 12}:${String(mm).padStart(2, '0')} ${ap}`; }
function update() {
  const t = +slider.value; const st = tankState(t);
  clock.textContent = fmt(t) + (t < m(0, 0) ? ' · 2 Dec 1984' : ' · 3 Dec 1984');
  let ev = EVENTS[0][1]; for (const [et, txt] of EVENTS) if (t >= et) ev = txt; eventEl.textContent = ev;
  released.textContent = `${Math.round(st.tonnes)} t`;
  tempV.textContent = `${Math.round(st.temp)} °C`; presV.textContent = st.pres >= 55 ? 'off the scale' : `${Math.round(st.pres)} psi`;
  tempG.style.transform = `rotate(${-120 + 240 * Math.min(1, st.temp / 220)}deg)`;
  presG.style.transform = `rotate(${-120 + 240 * Math.min(1, st.pres / 55)}deg)`;
  tankLevel.setAttribute('height', 52 * (1 - st.tonnes / 46)); tankLevel.setAttribute('y', 30 + 52 * (st.tonnes / 46));
  valve.classList.toggle('open', st.leak >= 1); plume.style.opacity = st.leak >= 1 ? 1 : st.leak > 0 ? .3 : 0;
  waterDrop.style.opacity = t < m(23, 0) ? 1 : 0;
  document.querySelectorAll('[data-sys]').forEach(el => el.classList.toggle('alarm', t >= m(0, 40)));
  draw(t);
}
slider.addEventListener('input', update);
let playing = false, last = 0;
function loop(now) {
  if (!playing) return;
  const dt = (now - last) / 1000; last = now;
  slider.value = Math.min(TMAX, +slider.value + dt * 14);
  update();
  if (+slider.value >= TMAX) { playing = false; playBtn.textContent = 'Play the night again'; return; }
  requestAnimationFrame(loop);
}
playBtn.addEventListener('click', () => {
  if (playing) { playing = false; playBtn.textContent = 'Play'; return; }
  if (+slider.value >= TMAX) slider.value = 0;
  playing = true; playBtn.textContent = 'Pause'; last = performance.now(); requestAnimationFrame(loop);
});
document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => { slider.value = b.dataset.jump; update(); }));
size(); update();
