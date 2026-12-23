// Machined cladding drawn at start-up: panel seams, fixings and hatches over a photo-scanned surface. Tiles in both directions.
import * as THREE from 'three';

const S = 2048, U = 1024, K = S / U; // layouts are in U units
function sheet(fill) { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = fill; g.fillRect(0, 0, S, S); return [c, g]; }
const slab = (k, x, y, w, d, r) => { k.beginPath(); k.roundRect(x, y, w, d, r); };
const grey = v => `rgb(${v},${v},${v})`;

/** scan: [colour, normal, roughness] textures, laid twice across the sheet. */
function make(seed, layout, hatches, scan, step = 26) {
  let a = seed; const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const [c, g] = sheet('#fff'), [hc, h] = sheet('#808080'), [rc, q] = sheet('#fff');
  for (const k of [g, h, q]) k.scale(K, K);
  g.fillStyle = '#4a4e57'; g.fillRect(0, 0, U, U); h.fillStyle = '#202020'; h.fillRect(0, 0, U, U);
  for (const [x, y, w, d] of layout) { // moulded panels with rounded corners, sitting proud of a dark joint
    const e = 3, R = Math.min(26, d * .3);
    q.fillStyle = grey(255 - Math.floor(r() * 90)); q.fillRect(x, y, w, d);
    g.fillStyle = grey(255 - Math.floor(r() * step)); slab(g, x + e, y + e, w - 2 * e, d - 2 * e, R); g.fill();
    for (let k = 0; k < 5; k++) { h.fillStyle = grey(56 + k * 24); slab(h, x + e + k * 1.3, y + e + k * 1.3, w - 2 * e - k * 2.6, d - 2 * e - k * 2.6, R); h.fill(); }
    g.strokeStyle = 'rgba(20,24,32,.05)'; for (let k = 0; k < 3; k++) { g.lineWidth = 5 + k * 6; slab(g, x + e, y + e, w - 2 * e, d - 2 * e, R); g.stroke(); }
    if (r() < hatches && w > 200 && d > 150) {
      const hx = x + w * .22, hy = y + d * .25, hw = w * .42, hd = d * .42; g.fillStyle = '#c4c4c4'; g.fillRect(hx, hy, hw, hd); h.fillStyle = '#585858'; h.fillRect(hx, hy, hw, hd);
      for (let k = 0; k < 5; k++) { g.fillStyle = '#6c6f76'; g.fillRect(hx + 12, hy + 12 + k * (hd - 24) / 5, hw - 24, 6); h.fillStyle = '#181818'; h.fillRect(hx + 12, hy + 12 + k * (hd - 24) / 5, hw - 24, 6); }
      g.fillStyle = '#777'; g.fillRect(x + w - 76, y + d - 40, 44, 5); g.fillRect(x + w - 76, y + d - 30, 26, 5);
    }
  }
  const lay = k => { k.setTransform(1, 0, 0, 1, 0, 0); return (img, mode) => { k.globalCompositeOperation = mode; for (let i = 0; i < 4; i++) k.drawImage(img, i % 2 * U, (i >> 1) * U, U, U); }; };
  lay(g)(scan[0].image, 'multiply'); lay(q)(scan[2].image, 'multiply');
  const H = h.getImageData(0, 0, S, S).data, [nc, n] = sheet('#8080ff'); lay(n)(scan[1].image, 'source-over');
  const N = n.getImageData(0, 0, S, S), D = N.data, M = S - 1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = (u, v) => H[((v & M) * S + (u & M)) * 4], i = (y * S + x) * 4;
    const dx = D[i] / 127.5 - 1 + (at(x - 1, y) - at(x + 1, y)) * .0065, dy = D[i + 1] / 127.5 - 1 + (at(x, y + 1) - at(x, y - 1)) * .0065, l = Math.hypot(dx, dy, 1);
    D[i] = (dx / l * .5 + .5) * 255; D[i + 1] = (dy / l * .5 + .5) * 255; D[i + 2] = (.5 / l + .5) * 255;
  }
  n.putImageData(N, 0, 0);
  return [c, nc, rc].map((k, i) => { const t = new THREE.CanvasTexture(k); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = i ? THREE.NoColorSpace : THREE.SRGBColorSpace; return t; });
}
export function panelTextures(scans) {
  const hull = [[0, 0, 680, 400], [680, 0, 344, 400], [0, 400, 344, 440], [344, 400, 680, 440], [0, 840, 1024, 184]];
  const wall = [[0, 0, 512, 700], [512, 0, 512, 700], [0, 700, 1024, 90], [0, 790, 340, 234], [340, 790, 342, 234], [682, 790, 342, 234]];
  const floor = [[0, 0, 512, 512], [512, 0, 512, 512], [0, 512, 512, 512], [512, 512, 512, 512]];
  const road = [[0, 0, U, 512], [0, 512, U, 512]];
  return { brick: make(7, hull, .5, scans.brick), wall: make(19, wall, .25, scans.wall), floor: make(31, floor, 0, scans.floor), asphalt: make(41, road, 0, scans.asphalt) };
}
