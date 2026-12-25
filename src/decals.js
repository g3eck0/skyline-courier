// Posters, stencils, graffiti, grime and screen contents, drawn once at start-up. Cells must match the helpers in tools/build_assets.py.
import * as THREE from 'three';

const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const C = 256;
function sheet(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function finish(c) { const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

export function decalSheet() {
  const [c, g] = sheet(C * 8, C * 8), r = seeded(12), pick = a => a[Math.floor(r() * a.length)];
  const cell = (x, y, w, h, f) => { g.save(); g.beginPath(); g.rect(x * C + 2, y * C + 2, w * C - 4, h * C - 4); g.clip(); g.translate(x * C, y * C); f(w * C, h * C); g.restore(); };
  const text = (s, x, y, size, color, align = 'center', max) => { g.font = `${size}px Michroma, sans-serif`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y, max); };
  const wear = (w, h, n) => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.globalAlpha = r(); g.fillRect(r() * w, r() * h, r() * 9, r() * 4); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  // posters: one planet, one line, plenty of empty space
  const ADS = [['TITAN', 'WEEKEND FARES', '#0b2a4a', '#ff8a3c'], ['EUROPA', 'SKI THE RIFT', '#0f4a66', '#dff4ff'], ['LUNA', 'JUST UP THE ROAD', '#20242e', '#d5dae2'], ['MARS', 'NOW WITH WEATHER', '#4a1a10', '#ff7a3a'], ['CERES', 'BUILT BY HAND', '#123b3c', '#6fe0d0'], ['VESTA', 'QUIET BY DESIGN', '#2a2348', '#a9a2ff'], ['PILOTS', 'WANTED, ALL ATMOSPHERES', '#d7dee6', '#e0561a'], ['SATURN', 'SEATS WITH A VIEW', '#1c2440', '#f2c27a']];
  ADS.forEach(([a, line, bg, c1], i) => cell(i, 0, 1, 2, (w, h) => {
    const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, bg); k.addColorStop(1, i === 6 ? '#b9c4d0' : '#070b14'); g.fillStyle = k; g.fillRect(8, 8, w - 16, h - 16); g.save(); g.beginPath(); g.rect(8, 8, w - 16, h - 16); g.clip();
    const x = w * (.35 + r() * .4), y = h * .56, d = 70 + r() * 60, q = g.createRadialGradient(x - d * .4, y - d * .4, d * .1, x, y, d); q.addColorStop(0, c1); q.addColorStop(1, bg); g.fillStyle = q; g.beginPath(); g.arc(x, y, d, 0, 7); g.fill();
    g.strokeStyle = c1; for (let n = 0; n < 5; n++) { g.globalAlpha = .7 - n * .12; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, d * 1.35 + n * 11, d * .3 + n * 4, -.3, 0, 7); g.stroke(); } g.globalAlpha = 1; g.restore();
    const ink = i === 6 ? '#121a26' : '#eef4fa'; text(a, w / 2, 74, 36, ink, 'center', w - 44); text(line, w / 2, h - 44, 13, ink, 'center', w - 40); g.fillStyle = c1; g.fillRect(w / 2 - 22, 92, 44, 4);
  }));
  [['CLEARANCE 3 M', '#f0b53c', '#14110a'], ['NO PARKING', '#d8431f', '#fff3e8'], ['LOADING ONLY', '', '#d8ab2e'], ['HIGH VOLTAGE', '#f0b53c', '#14110a']].forEach(([s, bg, ink], i) => cell(i * 2, 2, 2, 1, (w, h) => {
    if (bg) { g.fillStyle = bg; g.fillRect(14, 40, w - 28, h - 80); g.strokeStyle = ink; g.lineWidth = 7; g.strokeRect(26, 52, w - 52, h - 104); } text(s, w / 2, h / 2 + 24, 44, ink, 'center', w - 90); wear(w, h, 900);
  }));
  for (let i = 0; i < 8; i++) cell(i, 3, 1, 1, (w, h) => {
    if (i === 4) { g.fillStyle = '#d8ab2e'; g.beginPath(); g.moveTo(128, 20); g.lineTo(228, 130); g.lineTo(166, 130); g.lineTo(166, 236); g.lineTo(90, 236); g.lineTo(90, 130); g.lineTo(28, 130); g.fill(); wear(w, h, 500); return; }
    if (i % 3 === 1) { g.fillStyle = '#f0b53c'; g.beginPath(); g.moveTo(128, 18); g.lineTo(240, 224); g.lineTo(16, 224); g.fill(); text('!', 128, 204, 170, '#14110a'); wear(w, h, 160); return; }
    g.fillStyle = '#d9d6cb'; g.fillRect(16, 30, w - 32, h - 60); g.fillStyle = '#16151a'; if (i % 3 === 0) for (let q = 0; q < 34; q++) g.fillRect(28 + q * 6, 120, 1 + r() * 4, 76); else for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) if (r() < .5) g.fillRect(74 + x * 10, 100 + y * 10, 10, 10);
    text(pick(['UNIT 09', 'KEEP DRY', 'FRAGILE', 'THIS SIDE UP']), 128, 84, 44, '#16151a', 'center', 200); wear(w, h, 180);
  });
  for (let i = 0; i < 4; i++) cell(i * 2, 4, 2, 2, (w, h) => { // wall shapes: squiggle, wedge, dots, hoop
    const P = [['#d8431f', '#17877f', '#f0b53c'], ['#17877f', '#d86a8a', '#f0b53c'], ['#f0b53c', '#5b4a9c', '#d8431f'], ['#d86a8a', '#17877f', '#571016']][i]; g.lineCap = g.lineJoin = 'round';
    g.fillStyle = P[0]; g.beginPath(); g.arc(170 + i * 20, 210, 112, 0, 7); g.fill(); g.fillStyle = P[1]; g.beginPath(); g.moveTo(300, 420); g.lineTo(470, 380); g.lineTo(360, 210); g.fill();
    g.strokeStyle = '#231512'; g.lineWidth = 15; g.beginPath(); for (let k = 0; k < 8; k++) g[k ? 'lineTo' : 'moveTo'](70 + k * 48, 400 + (k % 2 ? 28 : -28)); g.stroke();
    g.strokeStyle = P[2]; g.lineWidth = 24; g.beginPath(); for (let k = 0; k <= 60; k++) g[k ? 'lineTo' : 'moveTo'](230 + k * 3.8, 110 + Math.sin(k * .42) * 38); g.stroke();
    g.fillStyle = '#231512'; for (let k = 0; k < 25; k++) { g.beginPath(); g.arc(60 + k % 5 * 27, 70 + Math.floor(k / 5) * 27, 6, 0, 7); g.fill(); }
  });
  for (let i = 0; i < 4; i++) cell(i, 6, 1, 2, (w, h) => { for (let q = 0; q < 46; q++) { const x = w * (.5 + (r() + r() - 1) * .42), l = h * (.25 + r() * .7), k = g.createLinearGradient(0, 0, 0, l), rust = i % 2 ? '70,34,14' : '8,8,12'; k.addColorStop(0, `rgba(${rust},.05)`); k.addColorStop(1, `rgba(${rust},0)`); g.fillStyle = k; g.fillRect(x, 0, 2 + r() * 12, l); } });
  for (let i = 0; i < 2; i++) cell(4 + i * 2, 6, 2, 2, (w, h) => { // oil, tyre arcs, scuffs
    for (let q = 0; q < 34; q++) { const x = w * (.25 + r() * .5), y = h * (.25 + r() * .5), d = 16 + r() * 95, k = g.createRadialGradient(x, y, 0, x, y, d); k.addColorStop(0, 'rgba(40,20,10,.035)'); k.addColorStop(1, 'rgba(6,6,10,0)'); g.fillStyle = k; g.fillRect(0, 0, w, h); }
    g.strokeStyle = 'rgba(40,20,10,.07)'; for (let q = 0; q < 9; q++) { g.lineWidth = 3 + r() * 13; g.beginPath(); g.arc(w * r(), h * (1 + r()), h * (.5 + r() * .5), 3.9, 5.3); g.stroke(); }
    for (let q = 0; q < 240; q++) { g.fillStyle = r() < .5 ? 'rgba(200,196,186,.16)' : 'rgba(40,20,10,.12)'; g.fillRect(w * (.1 + r() * .8), h * (.1 + r() * .8), 2 + r() * 20, 1 + r() * 2); }
  });
  return finish(c);
}

/** One metre of busy operator screen: route map, load graph, manifest, log. Tiles in every direction. */
export function screenSheet() {
  const S = 1024, [c, g] = sheet(S, S), r = seeded(5), cy = '#8fdcff', pk = '#ff8a3c', am = '#f4f8fc';
  g.fillStyle = '#061422'; g.fillRect(0, 0, S, S); g.strokeStyle = 'rgba(120,200,255,.13)'; g.lineWidth = 1; for (let i = 0; i <= S; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
  const t = (s, x, y, size, col) => { g.font = `700 ${size}px Saira, sans-serif`; g.fillStyle = col; g.fillText(s, x, y); };
  const box = (x, y, w, h, title) => { g.fillStyle = 'rgba(10,34,58,.85)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(120,200,255,.6)'; g.lineWidth = 2; g.strokeRect(x, y, w, h); g.fillStyle = cy; g.fillRect(x, y, w, 24); t(title, x + 8, y + 19, 21, '#061422'); };
  box(14, 14, 484, 484, 'ROUTES'); for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(120,200,255,.38)'; g.lineWidth = r() < .2 ? 5 : 2; g.beginPath(); let x = 24 + r() * 460, y = 48 + r() * 440; g.moveTo(x, y); for (let q = 0; q < 4; q++) { r() < .5 ? x = 24 + r() * 460 : y = 48 + r() * 440; g.lineTo(x, y); } g.stroke(); }
  for (const col of [pk, am]) { g.strokeStyle = g.fillStyle = col; g.lineWidth = 6; g.beginPath(); let x = 256, y = 270; g.moveTo(x, y); for (let q = 0; q < 6; q++) { q % 2 ? x = 50 + r() * 400 : y = 70 + r() * 400; g.lineTo(x, y); } g.stroke(); g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); }
  box(526, 14, 484, 232, 'LOAD'); g.beginPath(); for (let i = 0; i <= 46; i++) { const y = 140 + Math.sin(i * .4) * 34 + (r() - .5) * 44; i ? g.lineTo(536 + i * 10, y) : g.moveTo(536, y); } g.strokeStyle = cy; g.lineWidth = 4; g.stroke(); for (let i = 0; i < 30; i++) { g.fillStyle = i % 7 ? 'rgba(120,200,255,.5)' : pk; const h = 10 + r() * 44; g.fillRect(538 + i * 15.6, 238 - h, 10, h); }
  box(526, 266, 484, 232, 'MANIFEST'); for (let i = 0; i < 8; i++) { t(`${['NS', 'KS', 'DD', 'RY', 'AC'][i % 5]}-${1000 + Math.floor(r() * 8999)}`, 540, 318 + i * 23, 21, i % 5 === 2 ? am : cy); g.fillStyle = 'rgba(120,200,255,.22)'; g.fillRect(680, 304 + i * 23, 230, 12); g.fillStyle = i % 5 === 2 ? am : cy; g.fillRect(680, 304 + i * 23, 230 * r(), 12); t(r() < .8 ? 'OK' : 'LATE', 930, 318 + i * 23, 21, cy); }
  box(14, 526, 232, 484, 'GRID'); for (let y = 0; y < 15; y++) for (let x = 0; x < 7; x++) { g.fillStyle = [`rgba(120,200,255,${.12 + r() * .6})`, pk, am][r() < .84 ? 0 : r() < .5 ? 1 : 2]; g.fillRect(26 + x * 30, 562 + y * 29, 25, 23); }
  box(266, 526, 744, 232, 'TRAFFIC'); for (let q = 0; q < 5; q++) { g.strokeStyle = [cy, pk, am, cy, '#58f0a8'][q]; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 72; i++) g[i ? 'lineTo' : 'moveTo'](276 + i * 10, 586 + q * 34 + Math.sin(i * (.2 + q * .13)) * 11 + (r() - .5) * 9); g.stroke(); }
  box(266, 778, 744, 232, 'LOG'); for (let i = 0; i < 9; i++) { let x = 280; while (x < 960 * (.5 + r() * .5)) { const w = 14 + r() * 80; g.fillStyle = r() < .12 ? pk : 'rgba(120,225,245,.75)'; g.fillRect(x, 816 + i * 21, w, 10); x += w + 9; } }
  return finish(c);
}

/** Who a vehicle belongs to: a crescent moon for your own company, a comet for the hire firm. */
export function logo(name, own, ink, mark) {
  const [c, g] = sheet(1024, 192); g.fillStyle = g.strokeStyle = ink; g.beginPath(); g.arc(96, 96, 84, 0, 7); g.fill();
  g.font = '92px Michroma, sans-serif'; g.textBaseline = 'middle'; g.lineWidth = 5; g.fillText(name, 206, 100, 800); g.strokeText(name, 206, 100, 800);
  g.fillStyle = g.strokeStyle = mark; g.beginPath();
  if (own) { g.arc(96, 96, 58, .6, 5.1); g.arc(122, 78, 44, 4.6, 1.1, true); g.fill(); }
  else { g.arc(124, 72, 24, 0, 7); g.fill(); g.lineWidth = 9; g.lineCap = 'round'; for (const [x, y, l] of [[92, 72, 44], [100, 96, 62], [124, 106, 48]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * .75, y + l * .75); g.stroke(); } }
  const t = finish(c); t.flipY = true; return t;
}
