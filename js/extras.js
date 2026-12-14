// ---------- Live map (Leaflet) ----------
(function liveMap() {
  const el = document.getElementById('livemap');
  if (!el || !window.L) return;
  const map = L.map(el, { scrollWheelZoom: false }).setView([23.1, 74.2], 6);
  const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap contributors' });
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
  sat.addTo(map);
  L.control.layers({ 'Satellite': sat, 'Street map': street }).addTo(map);
  const EPI = [23.42, 70.32], BHUJ = [23.25, 69.67], PLANT = [23.281, 77.41];
  const quake = L.layerGroup().addTo(map), gas = L.layerGroup().addTo(map);
  [[120000, .08], [60000, .14], [25000, .25]].forEach(([r, o]) => L.circle(EPI, { radius: r, color: '#d1452b', weight: 1, fillColor: '#d1452b', fillOpacity: o }).addTo(quake));
  L.circleMarker(EPI, { radius: 9, color: '#fff', weight: 2, fillColor: '#d1452b', fillOpacity: 1 }).addTo(quake)
    .bindPopup('<b>Bhuj Earthquake epicentre</b><br>26 January 2001, 8:46 a.m.<br>Magnitude 7.7, about 17 km deep<br>Near Chobari, Bhachau taluka');
  L.circleMarker(BHUJ, { radius: 6, color: '#fff', weight: 2, fillColor: '#c8892e', fillOpacity: 1 }).addTo(quake).bindPopup('<b>Bhuj</b><br>District headquarters, badly damaged');
  L.circle([23.262, 77.425], { radius: 3600, color: '#8f80c0', weight: 1, fillColor: '#b8acd6', fillOpacity: .35 }).addTo(gas).bindPopup('Area reached by the gas cloud (approximate)');
  L.circleMarker(PLANT, { radius: 9, color: '#fff', weight: 2, fillColor: '#4b4363', fillOpacity: 1 }).addTo(gas)
    .bindPopup('<b>Union Carbide plant, Bhopal</b> (approximate)<br>Gas leak, night of 2–3 December 1984<br>About 40 tonnes of MIC escaped');
  const views = { india: [[23.1, 74.2], 6], bhuj: [EPI, 10], rann: [[23.95, 70.1], 9], bhopal: [PLANT, 14] };
  document.querySelectorAll('[data-fly]').forEach(b => b.addEventListener('click', () => { const [c, z] = views[b.dataset.fly]; map.flyTo(c, z, { duration: 1.8 }); }));
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { map.invalidateSize(); o.disconnect(); } }).observe(el);
})();

// ---------- Then & now sliders ----------
document.querySelectorAll('.tn-box').forEach(box => {
  const r = box.querySelector('input');
  r.addEventListener('input', () => box.style.setProperty('--p', r.value + '%'));
});

// ---------- Quiz ----------
(function quiz() {
  const box = document.getElementById('quiz-box'); if (!box) return;
  const Q = [
    ['When did the Bhuj earthquake strike?', ['26 January 2001', '15 August 2001', '26 January 1991', '3 December 1984'], 0, 'It struck on Republic Day, 26 January 2001, at 8:46 a.m.'],
    ['Which gas leaked at Bhopal?', ['Chlorine', 'Methyl isocyanate (MIC)', 'Ammonia', 'Carbon monoxide'], 1, 'About 40 tonnes of methyl isocyanate (MIC) escaped from Tank E610.'],
    ['Why did most people die in the Bhuj earthquake?', ['A tsunami', 'Fires', 'Buildings collapsed', 'Landslides'], 2, 'Most deaths came from collapsing stone houses and badly built flats.'],
    ['Kutch lies in which earthquake zone of India?', ['Zone II', 'Zone III', 'Zone IV', 'Zone V'], 3, 'Zone V is the highest-risk zone.'],
    ['Which of these could have prevented the Bhopal disaster?', ['Working safety systems', 'A bigger tank', 'More workers at night only', 'Nothing could'], 0, 'The refrigeration, scrubber and flare were off or broken. With them working, the leak could have been stopped.'],
  ];
  let i = 0, score = 0;
  function show() {
    if (i >= Q.length) {
      box.innerHTML = `<p class="q-score">You scored <b>${score} / ${Q.length}</b></p><p>${score === Q.length ? 'Perfect! ' : ''}Disasters are not only about nature: how we build and prepare matters.</p><button class="go" id="q-again">Try again</button>`;
      document.getElementById('q-again').onclick = () => { i = 0; score = 0; show(); };
      return;
    }
    const [q, opts, ans, why] = Q[i];
    box.innerHTML = `<p class="q-n">Question ${i + 1} of ${Q.length}</p><h3>${q}</h3><div class="q-opts">${opts.map((o, k) => `<button data-k="${k}">${o}</button>`).join('')}</div><p class="q-why" hidden></p>`;
    box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const k = +b.dataset.k;
      box.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (+x.dataset.k === ans) x.classList.add('right'); });
      if (k === ans) score++; else b.classList.add('wrong');
      const w = box.querySelector('.q-why'); w.hidden = false; w.innerHTML = (k === ans ? '<b>Correct.</b> ' : '<b>Not quite.</b> ') + why;
      const nx = document.createElement('button'); nx.className = 'go'; nx.textContent = i === Q.length - 1 ? 'See my score' : 'Next question';
      nx.onclick = () => { i++; show(); }; box.appendChild(nx);
    });
  }
  show();
})();

// ---------- 3D full screen ----------
document.getElementById('quake-full')?.addEventListener('click', () => {
  const s = document.getElementById('quake-stage');
  if (document.fullscreenElement) document.exitFullscreen(); else s.requestFullscreen?.();
});

// ---------- Presentation mode ----------
(function present() {
  const btn = document.getElementById('present'), ctl = document.querySelector('.pres-ctl'), pos = document.getElementById('pres-pos');
  if (!btn) return;
  const secs = [document.getElementById('top'), ...document.querySelectorAll('main > section[id]')];
  let cur = 0, on = false;
  const go = n => { cur = Math.max(0, Math.min(secs.length - 1, n)); secs[cur].scrollIntoView({ behavior: 'smooth' }); pos.textContent = `${cur + 1} / ${secs.length}`; };
  const nearest = () => { let best = 0, bd = 1e9; secs.forEach((s, k) => { const d = Math.abs(s.getBoundingClientRect().top - 50); if (d < bd) { bd = d; best = k; } }); return best; };
  function start() { on = true; document.body.classList.add('presenting'); ctl.hidden = false; document.documentElement.requestFullscreen?.().catch(() => {}); go(nearest()); }
  function stop() { on = false; document.body.classList.remove('presenting'); ctl.hidden = true; if (document.fullscreenElement) document.exitFullscreen(); }
  btn.onclick = start;
  document.getElementById('pres-next').onclick = () => go(nearest() + 1);
  document.getElementById('pres-prev').onclick = () => go(nearest() - 1);
  document.getElementById('pres-exit').onclick = stop;
  document.addEventListener('keydown', e => {
    if (!on || e.target.closest('input,textarea')) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(nearest() + 1); }
    if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(nearest() - 1); }
    if (e.key === 'Escape') stop();
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && on && !document.querySelector('#quake-stage:fullscreen')) stop(); });
})();
