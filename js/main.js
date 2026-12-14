// Risk calculator
const rs = ['r-h', 'r-v', 'r-c'].map(id => document.getElementById(id));
const out = document.getElementById('r-out'), bar = document.getElementById('r-bar'), word = document.getElementById('r-word');
function risk() {
  const [h, v, c] = rs.map(r => +r.value);
  rs.forEach(r => r.nextElementSibling.textContent = r.value);
  const score = Math.round(Math.min(100, (h * v / c) / (10 * 10 / 1) * 100 * 2.2));
  out.textContent = score; bar.style.width = score + '%';
  word.textContent = score > 60 ? 'Catastrophe likely' : score > 30 ? 'Serious disaster possible' : score > 12 ? 'Manageable emergency' : 'Low risk';
  bar.dataset.level = score > 60 ? 'high' : score > 30 ? 'mid' : 'low';
}
rs.forEach(r => r.addEventListener('input', risk));
document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
  b.dataset.preset.split(',').forEach((v, i) => rs[i].value = v); risk();
  document.getElementById('r-note').textContent = b.dataset.note;
}));
risk();

// Map tabs
document.querySelectorAll('[data-map]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[data-map]').forEach(x => x.setAttribute('aria-selected', x === b));
  document.getElementById('map-img').src = b.dataset.map;
  document.getElementById('map-img').alt = b.textContent;
  document.getElementById('map-cap').textContent = b.dataset.cap;
}));

// Lightbox
const lb = document.getElementById('lightbox'), lbImg = lb.querySelector('img'), lbCap = lb.querySelector('figcaption');
document.querySelectorAll('.gallery figure').forEach(f => f.addEventListener('click', () => {
  lbImg.src = f.querySelector('img').src; lbImg.alt = f.querySelector('img').alt; lbCap.innerHTML = f.querySelector('figcaption').innerHTML; lb.showModal();
}));
lb.addEventListener('click', e => { if (e.target === lb || e.target.closest('button')) lb.close(); });

// Nav: highlight current section
const links = [...document.querySelectorAll('nav.top a')];
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
}), { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('main > section[id]').forEach(s => io.observe(s));

// Expand / collapse all questions in a case study
document.querySelectorAll('[data-toggle-all]').forEach(b => b.addEventListener('click', () => {
  const ds = document.querySelectorAll(`#${b.dataset.toggleAll} details`);
  const open = ![...ds].every(d => d.open); ds.forEach(d => d.open = open); b.textContent = open ? 'Close all answers' : 'Open all answers';
}));
