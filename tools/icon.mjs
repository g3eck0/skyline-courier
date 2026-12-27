// Renders the app icon for manifest.webmanifest from the game's own models, without a browser: node tools/icon.mjs [output dir]
import { crc32, deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2] ?? 'assets', N = 1536;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- the models
const glb = readFileSync('assets/world.glb'), cut = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + cut)), bin = glb.subarray(28 + cut);
const read = i => {
  const a = gltf.accessors[i], T = a.componentType === 5126 ? Float32Array : a.componentType === 5123 ? Uint16Array : Uint32Array, n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
  const from = bin.byteOffset + (gltf.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(bin.buffer.slice(from, from + n * T.BYTES_PER_ELEMENT));
};
const model = (name, at = [0, 0, 0], k = 1) => gltf.meshes[gltf.nodes.find(o => o.name === name).mesh].primitives.map(p => {
  const pos = read(p.attributes.POSITION).map((v, i) => v * k + at[i % 3]), m = gltf.materials[p.material], { baseColorFactor: c = [1, 1, 1], metallicFactor: metal, roughnessFactor: rough } = m.pbrMetallicRoughness;
  return { pos, nor: read(p.attributes.NORMAL), idx: read(p.indices), mat: { name: m.name, color: m.name === 'card' ? [.52, .3, .14] : c.slice(0, 3), metal, rough, glow: m.name.startsWith('glow') } };
}).filter(p => p.mat.name !== 'decal');
// the van stays in the middle 80%, as Android crops the edges to its own shape
const van = model('van'), eye = [15.5, 3.4, 8.6], look = [2.9, 1.52, 0], city = model('city').filter(p => /wall|flats|tower|plate/.test(p.mat.name)), cityEye = [4, 16, 24], cityLook = [2, 27, -60];

// ---- triangles to pixels: nearest depth, normal and material for each
const view = (from, to) => { const f = unit(add(to, from, -1)), r = unit(cross(f, [0, 1, 0])); return { from, f, r, u: cross(r, f) }; };
function raster(parts, cam, size, project) {
  const z = new Float32Array(size * size).fill(1e9), nor = new Float32Array(size * size * 3), mat = new Array(size * size);
  for (const { pos, nor: ns, idx, mat: m } of parts) for (let t = 0; t < idx.length; t += 3) {
    const v = [0, 1, 2].map(k => { const i = idx[t + k] * 3, d = add([pos[i], pos[i + 1], pos[i + 2]], cam.from, -1); return [...project(dot(d, cam.r), dot(d, cam.u), dot(d, cam.f)), i]; });
    if (v.some(p => p[2] < .1)) continue; const [a, b, c] = v, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (!area) continue;
    const xs = v.map(p => p[0]), ys = v.map(p => p[1]);
    for (let y = Math.max(0, Math.ceil(Math.min(...ys) - .5)); y < size && y + .5 <= Math.max(...ys); y++) for (let x = Math.max(0, Math.ceil(Math.min(...xs) - .5)); x < size && x + .5 <= Math.max(...xs); x++) {
      const px = x + .5, py = y + .5, w1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area, w2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area, w0 = 1 - w1 - w2;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const d = 1 / (w0 / a[2] + w1 / b[2] + w2 / c[2]), i = y * size + x; if (d >= z[i]) continue;
      z[i] = d; mat[i] = m; for (let k = 0; k < 3; k++) nor[i * 3 + k] = w0 * ns[a[3] + k] + w1 * ns[b[3] + k] + w2 * ns[c[3] + k];
    }
  }
  return { z, nor, mat };
}
const cam = view(eye, look), half = N / 2, lens = F => (x, y, d) => [half + x / d * F, half - y / d * F, d];
const F = half * 4.75, shot = raster(van, cam, N, lens(F)), cityCam = view(cityEye, cityLook), cityF = half * 1.75, far0 = raster(city, cityCam, N, lens(cityF));
const KEY = unit([.5, .85, .6]), M = 2048, S = M / 9, sun = view(add(look, KEY, 40), look), shade = raster(van, sun, M, (x, y, d) => [M / 2 + x * S, M / 2 - y * S, d]).z;
const lit = p => { // 0 in shadow to 1 in the light
  const d = add(p, sun.from, -1), x = M / 2 + dot(d, sun.r) * S, y = M / 2 - dot(d, sun.u) * S, z = dot(d, sun.f) - .035; let n = 0;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) n += z < (shade[Math.floor(y + j * 2) * M + Math.floor(x + i * 2)] ?? 1e9); return n / 49;
};

// ---- light: a cool moon, and a night sky with neon on two sides for the bodywork to reflect
const sky = d => { const up = d[1], s = mix([.05, .09, .17], [.5, .68, .95], smooth(up, -.05, .75)), h = Math.exp(-((up - .06) ** 2) / .012); return add(add(s, [1.5, .5, .16], h * smooth(-d[2], -.5, .7)), [.2, .75, 1], h * .8 * smooth(d[2], -.3, .8)); };
const haze = y => add(mix([.004, .007, .02], [.03, .10, .22], smooth(y, 0, .75)), [.95, .24, .05], .42 * Math.exp(-(((y - .66) / .2) ** 2)));
const hash = (...v) => { const s = Math.sin(v.reduce((t, a, i) => t + Math.floor(a) * [127.1, 311.7, 74.7][i], 0)) * 43758.5453; return s - Math.floor(s); };
function back(x, y, i) { // behind the van: the game's city in the haze, with some windows lit
  const m = far0.mat[i], sky = haze(y / N); if (!m) return sky.map(a => a * (1 - .75 * smooth(y / N, .7, 1)));
  const d = far0.z[i], p = add(cityEye, add(add(cityCam.f, cityCam.r, (x + .5 - half) / cityF), cityCam.u, (half - y - .5) / cityF), d), side = Math.abs(far0.nor[i * 3]) > .5 ? p[2] : p[0], fog = 1 - Math.exp(-d / 110);
  let c = m.color.map(a => a * .05);
  if (/flats|tower/.test(m.name) && Math.abs(far0.nor[i * 3 + 1]) < .5) { const u = side / 2, v = p[1] / 2.6, r = hash(u, v, d / 12); c = r > .62 && u - Math.floor(u) < .62 && v - Math.floor(v) < .5 ? (r > .8 ? [1.3, .62, .2] : [.35, .75, 1.1]) : [.006, .010, .022]; }
  return mix(c, sky, fog).map(a => a * (1 - .75 * smooth(y / N, .7, 1)));
}
const col = new Float32Array(N * N * 3), glow = new Float32Array(N * N * 3);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = y * N + x, m = shot.mat[i]; let c;
  if (!m) c = back(x, y, i);
  else {
    const ray = add(add(cam.f, cam.r, (x + .5 - half) / F), cam.u, (half - y - .5) / F), p = add(eye, ray, shot.z[i]), v = unit(ray.map(a => -a)); let n = unit([...shot.nor.subarray(i * 3, i * 3 + 3)]); if (dot(n, v) < 0) n = n.map(a => -a);
    if (m.glow) { c = m.color.map(a => a * 2.4); glow.set(c, i * 3); } else {
      const nl = clamp(dot(n, KEY)) * lit(add(p, n, .02)), h = unit(add(KEY, v)), a2 = m.rough ** 4, nh = clamp(dot(n, h)), spec = a2 / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2) * .25;
      const fr = (1 - clamp(dot(n, v))) ** 5, f0 = mix([.04, .04, .04], m.color, m.metal), r = add(n.map(a => a * 2 * dot(n, v)), v, -1), env = mix(sky(r), sky(n), m.rough), amb = mix([.10, .11, .16], [.42, .52, .7], n[1] * .5 + .5);
      c = m.color.map((b, k) => b * (1 - m.metal * .6) * (nl * [1.15, 1.25, 1.45][k] + amb[k] * .6) + (f0[k] + (1 - f0[k]) * fr * (1 - m.rough)) * (env[k] * .75 + Math.min(spec, 4) * nl * 1.3));
    }
  }
  col.set(c, i * 3);
}

// ---- bloom around the lights, then down to each size
const Q = N / 4; let soft = new Float32Array(Q * Q * 3); for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) soft[((Math.floor(i / N) >> 2) * Q + ((i % N) >> 2)) * 3 + k] += glow[i * 3 + k] / 16;
const blur = (src, r) => { for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Float32Array(src.length); for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) for (let j = -2 * r; j <= 2 * r; j++) { const X = x + j * dx, Y = y + j * dy; if (X < 0 || Y < 0 || X >= Q || Y >= Q) continue; const w = Math.exp(-j * j / (r * r)) / (r * 1.772); for (let k = 0; k < 3; k++) o[(y * Q + x) * 3 + k] += src[(Y * Q + X) * 3 + k] * w; } src = o; } return src; };
const near = blur(soft, 4), far = blur(soft, 16), film = v => clamp(v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14)), srgb = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
const at = (x, y) => { const i = (y * N + x) * 3, q = ((y >> 2) * Q + (x >> 2)) * 3; return [0, 1, 2].map(k => film((col[i + k] + near[q + k] * .5 + far[q + k] * .9) * .8)); };

const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
for (const n of [192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1)), s = N / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let c = [0, 0, 0]; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) c = add(c, at(x * s + i, y * s + j)); c.forEach((v, k) => { raw[y * (n * 3 + 1) + 1 + x * 3 + k] = Math.round(srgb(v / s / s)); }); }
  const head = Buffer.alloc(13); head.writeUInt32BE(n); head.writeUInt32BE(n, 4); head.set([8, 2], 8); // 8 bits, RGB
  writeFileSync(`${OUT}/icon-${n}.png`, Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
