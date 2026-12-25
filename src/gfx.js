// Renderer, night haze, materials, wet-street mirror and the film-look post chain. Tuned for 1080p on integrated graphics.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import worldGlb from '../assets/world.glb';
import lightBase from '../assets/light_base.webp';
import lightUpper from '../assets/light_upper.webp';
import lightDress from '../assets/light_dress.webp';
import dayBase from '../assets/light_base_day.webp';
import dayUpper from '../assets/light_upper_day.webp';
import dayDress from '../assets/light_dress_day.webp';
import { FRONT } from './layout.js';
import { settings, choose } from './settings.js';
import { decalSheet, screenSheet } from './decals.js';
import { panelTextures } from './panels.js';
import { createStill } from './still.js';
import { createWelder } from './weld.js';
import c0 from '../assets/asphalt_color.webp'; import n0 from '../assets/asphalt_normal.webp'; import r0 from '../assets/asphalt_rough.webp';
import c1 from '../assets/floor_color.webp'; import n1 from '../assets/floor_normal.webp'; import r1 from '../assets/floor_rough.webp';
import c2 from '../assets/brick_color.webp'; import n2 from '../assets/brick_normal.webp'; import r2 from '../assets/brick_rough.webp';
import c3 from '../assets/corr_color.webp'; import n3 from '../assets/corr_normal.webp'; import r3 from '../assets/corr_rough.webp';
import c4 from '../assets/shutter_color.webp'; import n4 from '../assets/shutter_normal.webp'; import r4 from '../assets/shutter_rough.webp';
import c5 from '../assets/wall_color.webp'; import n5 from '../assets/wall_normal.webp'; import r5 from '../assets/wall_rough.webp';
import c7 from '../assets/paint_color.webp'; import n7 from '../assets/paint_normal.webp'; import r7 from '../assets/paint_rough.webp';
import c8 from '../assets/steel_color.webp'; import n8 from '../assets/steel_normal.webp'; import r8 from '../assets/steel_rough.webp';
import c9 from '../assets/plastic_color.webp'; import n9 from '../assets/plastic_normal.webp'; import r9 from '../assets/plastic_rough.webp';
import c10 from '../assets/cloth_color.webp'; import n10 from '../assets/cloth_normal.webp'; import r10 from '../assets/cloth_rough.webp';
import c11 from '../assets/leather_color.webp'; import n11 from '../assets/leather_normal.webp'; import r11 from '../assets/leather_rough.webp';
import c12 from '../assets/card_color.webp'; import n12 from '../assets/card_normal.webp'; import r12 from '../assets/card_rough.webp';
import flatsC from '../assets/flats_color.webp'; import flatsG from '../assets/flats_glow.webp';
import towerC from '../assets/tower_color.webp'; import towerG from '../assets/tower_glow.webp';

const SETS = { asphalt: [c0, n0, r0], floor: [c1, n1, r1], brick: [c2, n2, r2], corr: [c3, n3, r3], shutter: [c4, n4, r4], wall: [c5, n5, r5], paint: [c7, n7, r7], steel: [c8, n8, r8], plastic: [c9, n9, r9], cloth: [c10, n10, r10], leather: [c11, n11, r11], card: [c12, n12, r12] };
/** Which scan each material wears; first match wins, anything unlisted uses the scan named before its '_'. */
const WEARS = [[/^(paint_glass|tag|decal)$/, null], [/^(paint_steel|cloth_hair|plate.*)$/, 'steel'], [/^(paint_dark|paint_black|suit_joint)$/, 'plastic'], [/^(cloth_(boot|glove|skin)|paint_leaf)$/, 'leather'], [/^(paint|rust|band|suit|floor_b)/, 'paint'], [/^wet$/, 'asphalt']];
const REPEAT = { paint: 2, steel: 2, plastic: 4, cloth: 2, leather: 2 }, BUMP = { paint: .3, steel: .7, plastic: .8, leather: .9, cloth: 1.2 };
const STREET_Y = -.15;

// ---------------------------------------------------------------- the hour: every material reads these. uDay is daylight, uGlow the warmth of dawn and dusk, uSun the colour of the baked sunlight
export const flash = { value: 0 }; // lightning
const sky3 = { uFlash: flash, uDay: { value: 0 }, uGlow: { value: 0 }, uSun: { value: new THREE.Color(0, 0, 0) }, uLamp: { value: 1 }, uNear: { value: 14 }, uMist: { value: 0 } }; // uMist: how much fog lies in the street
THREE.Material.prototype.onBeforeCompile = s => { Object.assign(s.uniforms, sky3); };
// smog: warm one way, teal the other, thicker near the street
const HAZE = `
uniform float uFlash, uDay, uGlow, uNear, uMist;
vec3 hazeColor(vec3 d) {
  float side = d.x * 0.5 + 0.5, low = exp(-max(d.y, 0.0) * 4.0);
  vec3 c = mix(vec3(0.40, 0.33, 0.30), vec3(0.15, 0.27, 0.42), smoothstep(0.1, 0.9, side));
  vec3 night = mix(mix(vec3(0.016, 0.040, 0.120), vec3(0.085, 0.115, 0.290), smoothstep(0.62, 0.16, d.y)), c, low * low) * 0.62;
  vec3 day = mix(vec3(0.10, 0.24, 0.52), vec3(0.50, 0.62, 0.74), pow(clamp(1.0 - d.y, 0.0, 1.0), 3.0)) * 0.95;
  vec3 dusk = mix(vec3(0.05, 0.07, 0.24), mix(vec3(0.95, 0.36, 0.14), vec3(0.62, 0.22, 0.34), side), low) * (0.35 + 0.55 * low);
  return mix(mix(night, day, uDay), dusk, uGlow * 0.62) + vec3(0.55, 0.62, 0.9) * uFlash * (0.25 + 0.5 * low);
}
float hazeAmount(vec3 rel, float camY) {
  float k = 0.03, dy = k * rel.y, slab = abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy, far = max(length(rel) - uNear, 0.0);
  return 1.0 - exp(-0.0125 * (1.0 - 0.62 * uDay) * exp(-k * max(camY, 0.0)) * far * slab);
}
// fog lying over the street, about as deep as a van is high, lit by the two street lamps. None gets into the garage.
vec4 mist(vec3 rel, vec3 eye) {
  vec3 p = eye + rel, d = normalize(rel); vec2 room = max(vec2(abs(p.x) - 7.6, abs(p.z + 1.8) - 3.8), 0.0);
  float a = 1.0 - exp(-uMist * 0.55 * exp(-max(p.y, 0.0) / 1.3) / max(-d.y, 0.2)); a *= smoothstep(0.0, 2.5, length(room));
  vec2 l = p.xz - vec2(p.x < 1.8 ? -9.6 : 13.2, ${(5.7 + FRONT).toFixed(1)}); float lamp = exp(-dot(l, l) / 14.0) * (1.0 - uDay);
  return vec4(mix(vec3(0.045, 0.080, 0.140), hazeColor(d) * 0.7 + 0.06, max(uDay, uGlow * 0.6)) + vec3(0.24, 0.40, 0.56) * lamp, a);
}`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRel;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogRel = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogRel;\n${HAZE}\n#endif`;
// the clamp keeps one stray infinite pixel from blacking out the bloom
THREE.ShaderChunk.tonemapping_fragment = `#ifdef USE_FOG
 gl_FragColor.rgb = mix(clamp(gl_FragColor.rgb, 0.0, 30.0), hazeColor(normalize(vFogRel)), hazeAmount(vFogRel, cameraPosition.y));
 if (uMist > 0.0) { vec4 low = mist(vFogRel, cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, low.rgb, low.a); }
#endif
${THREE.ShaderChunk.tonemapping_fragment}`;
THREE.ShaderChunk.fog_fragment = '';

/** Panel sheets cover 3 to 5 m, so even fully zoomed in a 1080p screen never shows more than 1024 of one; full size took four times the memory. */
async function slim(t) { t.image = await createImageBitmap(t.image, { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
const loadTex = (url, srgb, repeat = true) => new Promise((ok, bad) => new THREE.TextureLoader().load(url, t => {
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  ok(t);
}, undefined, bad));
/** Mean linear colour, so a material's own colour decides the final shade and the scan only adds detail. */
function mean(tex, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(tex.image, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data, m = [0, 0, 0], col = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) { col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace); m[0] += col.r / 256; m[1] += col.g / 256; m[2] += col.b / 256; }
  return m;
}

// scale and max are shares of the screen's real pixels, px caps the total for very dense screens
export const QUALITY = [
  { name: 'Low', scale: .7, max: .7, px: 1.6e6, msaa: 0, mirror: 0, shadow: 1024 },
  { name: 'Balanced', scale: .85, max: .85, px: 2.2e6, msaa: 0, mirror: .4, shadow: 1024 },
  { name: 'High', scale: 1, max: 1.5, px: 3.4e6, msaa: 4, mirror: .5, shadow: 2048 },
];

export async function createGfx(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'), gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
  const asked = new URLSearchParams(location.search).get('gfx');
  let level = asked !== null ? +asked : Number(settings.gfx ?? (/nvidia|geforce|rtx|radeon rx|apple m/i.test(gpu) ? 2 : 1));
  if (!(level >= 0 && level <= 2)) level = 1;
  // losing the context means the GPU ran out of room: come back lighter
  canvas.addEventListener('webglcontextlost', () => { if (!document.hidden && level > 0) choose('gfx', level - 1); setTimeout(() => location.reload(), 400); });

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 16 / 9, .5, 900);
  scene.fog = new THREE.FogExp2(0, 1); // switches USE_FOG on; the maths is ours
  const names = Object.keys(SETS);
  const [gltf, lmBase, lmUpper, lmDress, sunBase, sunUpper, sunDress, fc, fg, tc, tg, ...packs] = await Promise.all([
    new GLTFLoader().parseAsync(worldGlb.buffer.slice(worldGlb.byteOffset, worldGlb.byteOffset + worldGlb.byteLength), ''),
    loadTex(lightBase, true, false), loadTex(lightUpper, true, false), loadTex(lightDress, true, false), loadTex(dayBase, true, false), loadTex(dayUpper, true, false), loadTex(dayDress, true, false), loadTex(flatsC, true), loadTex(flatsG, true), loadTex(towerC, true), loadTex(towerG, true),
    ...names.map(n => Promise.all(SETS[n].map((u, i) => loadTex(u, i === 0)))),
  ]);
  const tex = Object.fromEntries(names.map((n, i) => [n, packs[i]]));
  const sheets = panelTextures(tex); await Promise.all(Object.values(sheets).flat().map(slim)); Object.assign(tex, sheets);
  const avg = Object.fromEntries(names.map(n => [n, [mean(tex[n][0])[1], mean(tex[n][2], false)[1]]]));
  for (const n in REPEAT) for (const t of tex[n]) t.repeat.setScalar(REPEAT[n]);
  lmBase.channel = lmUpper.channel = lmDress.channel = 1; lmBase.day = sunBase; lmUpper.day = sunUpper; lmDress.day = sunDress;

  // ---------------------------------------------------------------- street mirror
  const mirror = { target: new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam: new THREE.PerspectiveCamera(), matrix: { value: new THREE.Matrix4() }, on: { value: 0 }, time: { value: 0 }, rain: { value: .5 }, map: { value: null } };
  mirror.map.value = mirror.target.texture;
  const mats = {}, wets = [], sheet = decalSheet(), screens = screenSheet();
  const WET = `
    float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
    vec2 ripple(vec2 p, float t) { // drops landing in a jittered grid
      vec2 sum = vec2(0.0);
      for (int k = 0; k < 2; k++) {
        vec2 q = p * (1.7 + float(k) * 1.3) + float(k) * 7.3, id = floor(q); float r = h21(id), a = fract(t * (0.9 + r * 0.5) + r * 9.0);
        vec2 d = fract(q) - 0.5 - (vec2(h21(id + 3.1), h21(id + 8.7)) - 0.5) * 0.4; float l = length(d);
        sum += d / max(l, 1e-3) * sin(36.0 * (l - a * 0.5)) * smoothstep(0.09, 0.0, abs(l - a * 0.5)) * (1.0 - a);
      }
      return sum;
    }`;
  const SHINE = `uniform sampler2D uMirror; uniform float uMirrorOn, uTime, uRain; varying vec4 vMir; varying vec3 vW;${WET}
    const float pud = 0.55;
    vec3 shine() { // what the wet street reflects
      vec3 vd = normalize(cameraPosition - vW); float fr = 0.05 + 0.95 * pow(1.0 - max(vd.y, 0.0), 4.0);
      vec2 muv = vMir.xy / vMir.w + ripple(vW.xz, uTime) * 0.010 * uRain * pud; float lod = mix(3.6, 0.6, pud);
      vec3 refl = vec3(0.0);
      for (int i = -2; i <= 2; i++) refl += texture2D(uMirror, muv + vec2(0.0, float(i) * mix(0.022, 0.003, pud)), lod).rgb;
      return min(refl / 5.0, vec3(6.0)) * uMirrorOn * mix(0.30, 1.0, pud) * clamp(fr * 4.2, 0.0, 0.95);
    }`, shineUniforms = { uMirror: mirror.map, uMirrorM: mirror.matrix, uMirrorOn: mirror.on, uTime: mirror.time, uRain: mirror.rain };
  // laid over the picture of the street in still.js: only the reflection moves, so only that is worked out each frame
  const sheen = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetUnits: -2, fog: false, uniforms: { ...sky3, ...shineUniforms },
    vertexShader: 'uniform mat4 uMirrorM; varying vec4 vMir; varying vec3 vW; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vMir = uMirrorM * wp; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `${HAZE} ${SHINE} void main() { gl_FragColor = vec4(shine() * (1.0 - hazeAmount(vW - cameraPosition, cameraPosition.y)) * (1.0 - mist(vW - cameraPosition, cameraPosition).a), 1.0); }`,
  });

  function dress(src, lit) {
    const key = src.name + (lit ? lit.name : '');
    if (mats[key]) return mats[key];
    const [set] = src.name.split('_');
    let m;
    if (set === 'glow') m = new THREE.MeshBasicMaterial({ color: src.color.clone().multiplyScalar({ glow_screen: 1.5, glow_soft: .55, glow_white: 2.4, glow_cool: 2.2, glow_thrust: 2.8 }[src.name] || 1.75), map: src.name === 'glow_screen' ? screens : null });
    else if (set === 'flats' || set === 'tower') {
      const [c, g] = set === 'flats' ? [fc, fg] : [tc, tg];
      m = new THREE.MeshStandardMaterial({ map: c, emissiveMap: g, emissive: 0xffffff, emissiveIntensity: .8, roughness: .7, metalness: 0, envMapIntensity: .55 });
    } else {
      m = new THREE.MeshStandardMaterial({ color: src.color, roughness: src.roughness, metalness: src.metalness });
      const wears = WEARS.find(([re]) => re.test(src.name)), name = wears ? wears[1] : set, t = tex[name];
      if (t) {
        [m.map, m.normalMap, m.roughnessMap] = t;
        m.userData.tint = 1 / avg[name][0]; m.color.multiplyScalar(m.userData.tint);
        m.roughness = src.roughness / avg[name][1];
        m.normalScale.setScalar(BUMP[name] || 1.2);
      }
      if (set === 'decal') { m.map = sheet; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
      if (/^(suit|paint|plate|rust|band)$/.test(set)) m.envMapIntensity = 1.2;
    }
    if (lit && m.isMeshStandardMaterial) {
      m.lightMap = lit; m.lightMapIntensity = 3 * Math.PI; // RANGE in build_assets.py
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, sky3, { uDayMap: { value: lit.day } });
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDayMap; uniform vec3 uSun; uniform float uLamp;');
        // the bake already holds all the bounced light, so use it alone for diffuse and let it dim reflections in dark corners
        s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          vec3 baked = texture2D(lightMap, vLightMapUv).rgb * uLamp + texture2D(uDayMap, vLightMapUv).rgb * uSun;
          // baked light has no direction, so bumps are shaded as if it came from up and in front
          vec3 from = normalize((viewMatrix * vec4(0.45, 0.70, 0.55, 0.0)).xyz);
          irradiance = baked * lightMapIntensity * clamp(1.0 + 1.7 * (dot(normal, from) - dot(nonPerturbedNormal, from)), 0.25, 1.9);
          radiance *= clamp(dot(baked, vec3(3.0)), 0.06, 1.0);`);
        if (set !== 'wet') return;
        Object.assign(s.uniforms, shineUniforms);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirrorM; varying vec4 vMir; varying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp = modelMatrix * vec4(transformed, 1.0); vW = wp.xyz; vMir = uMirrorM * wp;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHINE}`)
          .replace('#include <opaque_fragment>', 'outgoingLight = outgoingLight * mix(1.0, 0.45, pud) + shine();\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => (set === 'wet' ? 'wet' : 'lit');
    }
    m.name = src.name;
    return (mats[key] = m);
  }
  lmBase.name = 'base'; lmDress.name = 'dress'; lmUpper.name = 'upper';
  const models = {};
  for (const o of [...gltf.scene.children]) {
    models[o.name] = o;
    const lit = o.name === 'base' ? lmBase : o.name === 'dress' ? lmDress : /^(room_|level|roof|lid|sign|hall|rack_)/.test(o.name) ? lmUpper : null;
    o.traverse(c => {
      if (!c.isMesh) return;
      c.material = dress(c.material, lit);
      c.receiveShadow = !c.material.isMeshBasicMaterial;
      c.castShadow = c.receiveShadow && !lit && o.name !== 'city';
      if (c.isSkinnedMesh) c.frustumCulled = false;
      if (c.material.name === 'wet') { wets.push(c); }
    });
  }

  const { weld, recolour } = createWelder(tex); for (const n in models) if (!/^(base|dress|city)$/.test(n)) weld(models[n]);

  // ---------------------------------------------------------------- sky and light
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { ...sky3, uTime: mirror.time },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 d; uniform float uTime; ${HAZE} ${WET}
      void main() { vec3 v = normalize(d); vec2 p = v.xz / max(v.y + 0.18, 0.08); float n = vn(p * 1.3 + uTime * 0.01) * 0.55 + vn(p * 3.1 - uTime * 0.014) * 0.3 + vn(p * 7.0) * 0.15;
        float cloud = smoothstep(0.50, 0.68, vn(vec2(v.x / (abs(v.z) + 0.2) * 1.6, v.y * 15.0) + uTime * 0.004) * 0.7 + n * 0.3) * smoothstep(0.02, 0.14, v.y) * smoothstep(0.75, 0.3, v.y); // airbrushed bands of evening cloud
        vec3 c = mix(hazeColor(v), mix(vec3(0.24, 0.29, 0.36), vec3(0.95, 0.97, 1.0), uDay) + vec3(0.55, 0.12, -0.08) * uGlow, cloud * mix(0.35, 0.6, uDay));
        vec2 st = floor(v.xy / max(-v.z, 0.05) * 260.0); c += vec3(0.8, 0.9, 1.0) * step(0.9965, h21(st)) * step(v.z, 0.0) * smoothstep(0.10, 0.4, v.y) * h21(st + 3.0) * 0.8 * (1.0 - uDay);
        // a ringed planet, lit from the left
        vec2 q = (v.xy / max(-v.z, 0.05) - vec2(0.27, 0.26)) / 0.115; float r = length(q), on = step(v.z, 0.0);
        vec2 e = mat2(0.94, 0.34, -0.34, 0.94) * q; float ring = length(vec2(e.x, e.y * 4.6)), band = smoothstep(1.35, 1.4, ring) * smoothstep(2.25, 2.2, ring) * (0.55 + 0.45 * sin(ring * 34.0));
        vec3 nrm = vec3(q, sqrt(max(1.0 - r * r, 0.0))); float lit = pow(max(dot(nrm, normalize(vec3(-0.75, 0.35, 0.55))), 0.0), 0.8);
        vec3 body = mix(vec3(0.95, 0.52, 0.34), vec3(0.80, 0.74, 0.80), 0.5 + 0.5 * sin(e.y * 9.0 + sin(e.x * 3.0) * 0.5)) * lit * 0.75;
        c = mix(c, c * mix(0.35, 0.8, uDay) + body * mix(1.0, 0.55, uDay), smoothstep(1.0, 0.985, r) * on); c = mix(c, vec3(0.62, 0.66, 0.85) * 0.75, band * 0.65 * on * (1.0 - step(r, 1.0) * step(0.0, e.y))); + vec3(0.6, 0.7, 1.0) * uFlash * n * n * 1.2; c *= mix(0.12, 1.0, smoothstep(-0.42, -0.06, v.y)); /* dark ground beyond the last street */ gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);
  // one shadow lamp over the floor; the bake does the rest. Two coloured lamps give people and vehicles their neon edges
  const key = new THREE.SpotLight(0xe2efff, 85, 36, .86, .85, 1.7);
  let hung = 1.6; key.position.set(1.2, 13, 10.5); key.target.position.set(1.2, 0, 3); // hung: how much brighter it is for hanging higher, see lampAt key.castShadow = true;
  key.shadow.mapSize.setScalar(QUALITY[level].shadow); key.shadow.bias = -.0006; key.shadow.normalBias = .025; key.shadow.camera.near = 3; key.shadow.camera.far = 30;
  const pink = new THREE.PointLight(0xffc08a, 11, 15, 1.8), cyan = new THREE.PointLight(0x58c8ff, 24, 15, 1.8);
  pink.position.set(9.5, 3.2, 5.5); cyan.position.set(-6.5, 3.0, 5.5);
  const sun = new THREE.DirectionalLight(0xffffff, 0); sun.position.set(-3, 5, 8);
  scene.add(key, key.target, pink, cyan, sun);
  const WARM = new THREE.Color(1, .42, .16), NOON = new THREE.Color(1, .97, .92), { smoothstep: ss, lerp } = THREE.MathUtils;
  /** Move the sun, the sky and the lamps to an hour of the day, 0 to 24. */
  let hour = 0; const air = { night: 0, mist: 0 };
  function setHour(h) {
    hour = h;
    const up = Math.sin((h - 6) / 12 * Math.PI), day = ss(up, -.12, .42), glow = Math.exp(-(((up - .04) / .20) ** 2)), night = air.night = (1 - day) * (1 - glow * .6);
    air.mist = sky3.uMist.value = Math.max(mirror.rain.value * .9, .7 * Math.exp(-(((h - 5.6) / 1.3) ** 2)), .12 * night); // rain and early mornings are foggy
    sky3.uDay.value = day; sky3.uGlow.value = glow; sky3.uLamp.value = lerp(.56, .34, day);
    sky3.uSun.value.copy(WARM).lerp(NOON, ss(up, .02, .5)).multiplyScalar(day * .50 + glow * .24); sky3.uSun.value.r += .007 * (1 - day); sky3.uSun.value.g += .013 * (1 - day); sky3.uSun.value.b += .030 * (1 - day); // moonlight
    sun.color.copy(WARM).lerp(NOON, ss(up, .02, .5)); sun.intensity = day * 2 + glow; key.intensity = lerp(70, 40, day) * hung;
    for (const k in mats) if (/^(flats|tower)/.test(k)) mats[k].emissiveIntensity = lerp(.8, .10, day);
    grade.uniforms.exposure.value = lerp(lerp(1.45, 1.32, night), 1.10, day); bloom.threshold = lerp(1.0, 2.2, Math.max(day, glow * .7)); bloom.strength = lerp(.20, .38, night); grade.uniforms.punch.value = .6 * night; scene.environmentIntensity = lerp(1.5, 1.2, night);
  }

  // ---------------------------------------------------------------- post
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: QUALITY[level].msaa });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .20, .6, 1.1);
  composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, fade: { value: 0 }, bars: { value: 0 }, shift: { value: new THREE.Vector2() }, exposure: { value: 1.5 }, punch: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float time, fade, bars, exposure, punch; uniform vec2 shift; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 aces(vec3 c) { // Stephen Hill's fit
        c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
      }
      void main() {
        vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 ca = c * r2 * 0.0025, u = vUv + shift;
        vec3 col = vec3(texture2D(tDiffuse, u + ca).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u - ca).b);
        col = aces(col * exposure);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col *= pow(clamp(l / 0.16, 0.05, 3.0), punch); // at night the dark goes darker and the light brighter
        l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = max(mix(vec3(l), col, 1.10 + 0.25 * punch), 0.0);
        col += vec3(-0.002, 0.004, 0.014) * (1.0 - l) + vec3(0.006, 0.002, -0.004) * l;
        col *= 1.0 - 0.6 * r2 * r2 - 0.18 * r2;
        col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
        col += (hash(vUv * 917.0 + fract(time)) - 0.5) * 0.022;
        col *= fade * step(bars, vUv.y) * step(bars, 1.0 - vUv.y);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  composer.addPass(grade);
  const smooth = new FXAAPass(); // stands in for multisampling, which costs integrated graphics more than everything else together
  composer.addPass(smooth);
  composer.addPass(new ShaderPass({ // brings back the edge that smoothing and upscaling take away, least where contrast is already high
    uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main() {
        vec2 p = 1.0 / vec2(textureSize(tDiffuse, 0)); vec3 m = texture2D(tDiffuse, vUv).rgb, a = texture2D(tDiffuse, vUv + vec2(p.x, 0.0)).rgb, b = texture2D(tDiffuse, vUv - vec2(p.x, 0.0)).rgb, c = texture2D(tDiffuse, vUv + vec2(0.0, p.y)).rgb, d = texture2D(tDiffuse, vUv - vec2(0.0, p.y)).rgb;
        vec3 lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d))), w = -0.16 * sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0));
        gl_FragColor = vec4(clamp((m + (a + b + c + d) * w) / (1.0 + 4.0 * w), 0.0, 1.0), 1.0);
      }`,
  }));

  const sheens = wets.map(w => { const o = new THREE.Mesh(w.geometry, sheen); o.renderOrder = -1; o.visible = false; w.add(o); return o; }); // under the painted markings
  const hideInMirror = [...sheens], dry = [], still = createStill({ renderer, scene, camera, key, sky, mirror, wets });
  let scale = 1, slow = 0, fast = 0, wait = 3, auto = true, odd = false;
  const most = () => { const q = QUALITY[level]; return Math.min(devicePixelRatio * q.max, Math.sqrt(q.px / (innerWidth * innerHeight))); };
  function resize() {
    if (auto) scale = Math.min(scale, most());
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(scale); composer.setSize(innerWidth, innerHeight);
    const k = QUALITY[level].mirror || .02, mw = Math.max(8, Math.round(innerWidth * k)), mh = Math.max(8, Math.round(innerHeight * k)); mirror.target.setSize(mw, mh);
    still.fit(composer.renderTarget1.width, composer.renderTarget1.height, mw, mh);
  }
  function setLevel(n, save = true) {
    level = n; const q = QUALITY[n];
    if (save) choose('gfx', n);
    for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = q.msaa; t.dispose(); }
    key.shadow.mapSize.setScalar(q.shadow); key.shadow.map?.dispose(); key.shadow.map = null; still.relight(); still.on = !q.msaa; // pictures have no multisampling, and a computer that can afford it doesn't need them
    mirror.on.value = q.mirror ? 1 : 0; smooth.enabled = !q.msaa;
    scale = Math.min(most(), devicePixelRatio * q.scale); slow = fast = 0; wait = 3; resize();
  }
  addEventListener('resize', resize);
  setLevel(level, false);
  /** Resolution follows the frame rate before anything visible is switched off. */
  function govern(dt) {
    if (!auto || dt > .2) return;
    slow = dt > 1 / 36 ? slow + dt : Math.max(0, slow - dt * 2); fast = dt < 1 / 54 ? fast + dt : 0;
    const least = devicePixelRatio * .55;
    if (slow > 1.2) { slow = 0; wait = Math.min(60, wait * 2); if (scale > least * 1.01) { scale = Math.max(least, scale * .88); resize(); } else if (level > 0) setLevel(level - 1, false); } // the player's own choice stays saved
    else if (fast > wait && scale < most()) { fast = 0; scale = Math.min(most(), scale * 1.12); resize(); } // each slowdown makes it more careful about climbing again
  }

  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q4 = new THREE.Vector4(), look = new THREE.Vector3(), up = new THREE.Vector3(), pos = new THREE.Vector3(), rotM = new THREE.Matrix4();
  function drawMirror(use) {
    const c = mirror.cam;
    pos.setFromMatrixPosition(camera.matrixWorld); rotM.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rotM).add(pos); up.set(0, 1, 0).applyMatrix4(rotM);
    c.position.set(pos.x, 2 * STREET_Y - pos.y, pos.z); look.y = 2 * STREET_Y - look.y; c.up.set(up.x, -up.y, up.z); c.lookAt(look); c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    mirror.matrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // oblique near plane, so nothing under the street gets in
    plane.setFromNormalAndCoplanarPoint(up.set(0, 1, 0), pos.set(0, STREET_Y, 0)).applyMatrix4(c.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = c.projectionMatrix, e = p.elements;
    q4.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q4)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - .003; e[14] = clip.w;
    const vis = [...wets, ...hideInMirror, ...dry].map(o => [o, o.visible]); for (const [o] of vis) o.visible = false;
    const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; still.puddles.visible = use;
    sky.position.copy(c.position); renderer.setRenderTarget(mirror.target); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = sh; still.puddles.visible = false; for (const [o, v] of vis) o.visible = v;
  }
  function render(dt) {
    govern(dt);
    mirror.time.value += dt; grade.uniforms.time.value = (grade.uniforms.time.value + dt) % 10;
    const flash = sky3.uFlash.value > .004, mirrored = !!QUALITY[level].mirror, use = still.ready(flash);
    odd = !odd; if (mirrored && (odd || !use)) drawMirror(use); // ripples blur it, so every other frame will do while the view is still
    sky.position.copy(camera.position); still.main.visible = use; for (const o of sheens) o.visible = use && mirrored;
    composer.render(dt);
    still.main.visible = false; for (const o of sheens) o.visible = false; still.renew(dt, hour, flash, mirrored);
  }
  /** Capture the garage itself, as lit at night, as the light that falls on people, boxes and vehicles. */
  function probe() {
    setHour(0); sky3.uMist.value = 0;
    const cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.2, 200, cube), pm = new THREE.PMREMGenerator(renderer);
    cam.position.set(1.5, 1.7, 2.6); cam.layers.enableAll(); scene.add(cam); sky.position.copy(cam.position);
    key.visible = false; cam.update(renderer, scene); key.visible = true;
    scene.environment?.dispose?.(); scene.environment = pm.fromCubemap(cube.texture).texture; 
    scene.remove(cam); cube.dispose(); pm.dispose();
  }
  /** How far away a point would be through the ordinary lens, for things that keep their size on screen. */
  const span = p => camera.position.distanceTo(p) * Math.tan(camera.fov * Math.PI / 360) / Math.tan(16 * Math.PI / 180);
  /** The shadow lamp hangs over the floor being looked at. On the ground it hangs higher and further out, so it takes in the forecourt too. */
  const lampAt = y => { if (key.target.position.y === y) return; key.position.set(1.2, y ? 9.5 + y : 13, y ? 6.5 : 10.5); key.target.position.set(1.2, y, y ? -.8 : 3); key.intensity *= (y ? 1 : 1.6) / hung; hung = y ? 1 : 1.6; pink.position.y = 3.2 + y; cyan.position.y = 3 + y; };
  return { span, lampAt, air, near: sky3.uNear, renderer, scene, camera, models, mats, tex, key, pink, cyan, look: grade.uniforms, setHour, rain: mirror.rain, time: mirror.time, hideInMirror, dry, still, weld, recolour, probe, render, gpu, setLevel, get level() { return level; }, get scale() { return scale; }, fix(s) { auto = false; scale = s; resize(); } };
}
