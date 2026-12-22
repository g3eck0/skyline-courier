// Renderer, sky, height fog, materials and the film-look post chain.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import worldGlb from '../assets/world.glb';
import skyUrl from '../assets/sky.webp';
import lightmapUrl from '../assets/lightmap.webp';
import deckC from '../assets/deck_color.webp'; import deckN from '../assets/deck_normal.webp'; import deckO from '../assets/deck_orm.webp';
import hullC from '../assets/hull_color.webp'; import hullN from '../assets/hull_normal.webp'; import hullO from '../assets/hull_orm.webp';
import glassC from '../assets/glass_color.webp'; import glassN from '../assets/glass_normal.webp'; import glassO from '../assets/glass_orm.webp';
import gridC from '../assets/grid_color.webp'; import gridN from '../assets/grid_normal.webp'; import gridO from '../assets/grid_orm.webp';
import bandC from '../assets/band_color.webp'; import bandN from '../assets/band_normal.webp'; import bandO from '../assets/band_orm.webp';

export const SUN = new THREE.Vector3(-0.514, 0.7415, 0.431).normalize(); // same sun as the lightmap bake
const SUN_GLSL = `vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})`;

// ---------------------------------------------------------------- aerial perspective
// Haze thickens towards the streets and warms towards the sun. The sky dome fades into the same colour.
const HAZE = `
vec3 hazeColor(vec3 d) {
  float s = max(dot(d, ${SUN_GLSL}), 0.0);
  return mix(vec3(0.42, 0.60, 0.82), vec3(0.98, 0.80, 0.60), 0.75 * pow(s, 3.0)) + vec3(1.0, 0.75, 0.45) * 0.35 * pow(s, 24.0);
}
float hazeAmount(vec3 rel, float camY) {
  const float k = 0.011;
  float dy = k * rel.y;
  float slab = abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy;
  return 1.0 - exp(-0.00062 * exp(-k * camY) * length(rel) * slab);
}`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRel;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogRel = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogRel;\n${HAZE}\n#endif`;
// Haze goes in before tone mapping. The clamp keeps sun glints inside half-float range: one infinite pixel and bloom blacks out the frame.
THREE.ShaderChunk.tonemapping_fragment = `#ifdef USE_FOG
 gl_FragColor.rgb = mix(clamp(gl_FragColor.rgb, 0.0, 40.0), hazeColor(normalize(vFogRel)), hazeAmount(vFogRel, cameraPosition.y));
#endif
${THREE.ShaderChunk.tonemapping_fragment}`;
THREE.ShaderChunk.fog_fragment = '';
export const OUTPUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

// Quality level. 0: desktop. 1: phones, quarter-size textures and no multisampling. 2: no post-processing. 3: no shadows either.
const LEVEL_KEY = 'skyline-gfx', asked = new URLSearchParams(location.search).get('gfx');
const recall = () => { try { return Number(localStorage.getItem(LEVEL_KEY)) || 0; } catch { return 0; } };
const remember = n => { try { localStorage.setItem(LEVEL_KEY, n); return true; } catch { return false; } };
const startLevel = asked !== null ? Number(asked) || 0 : Math.max(recall(), matchMedia('(pointer: coarse)').matches ? 1 : 0);
export const lite = startLevel > 0;

function halve(img) {
  const c = document.createElement('canvas');
  c.width = img.width / 2; c.height = img.height / 2;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const loadTex = (url, srgb, repeat = true) => new Promise((ok, bad) => new THREE.TextureLoader().load(url, t => {
  if (lite) t.image = halve(t.image);
  t.flipY = false; // glTF UV convention
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lite ? 2 : 8; }
  ok(t);
}, undefined, bad));

function skyDome(tex) {
  tex.flipY = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { sky: { value: tex } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform sampler2D sky; varying vec3 d; ${HAZE}
      void main() {
        vec3 v = normalize(d);
        float c = cos(1.84656), s = sin(1.84656);
        vec2 b = vec2(c * v.x + s * v.z, s * v.x - c * v.z);
        vec2 uv = vec2(0.5 - atan(b.y, b.x) / 6.2831853, asin(clamp(v.y, 0.0, 1.0)) / 1.5707963);
        vec3 col = texture2D(sky, vec2(uv.x, max(uv.y, 0.002))).rgb * 3.0;
        gl_FragColor = vec4(mix(col, hazeColor(v), exp(-max(v.y, 0.0) * 9.0) * 0.96), 1.0);${OUTPUT}
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

export async function createGfx(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; // graded in the last pass
  const problems = [];
  renderer.debug.onShaderError = (gl, program, vs, fs) => problems.push((gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(program) || 'link failed').slice(0, 160));
  canvas.addEventListener('webglcontextlost', () => {
    problems.push('the browser took back graphics memory');
    // Losing it in the background is routine. Losing it in view means we asked for too much, so come back lighter.
    const heavy = !document.hidden, again = () => location.reload();
    if (!heavy) return document.addEventListener('visibilitychange', again, { once: true });
    if (level >= 3 || asked !== null || !remember(Math.max(level, startLevel) + 1)) return fail();
    setTimeout(again, 300);
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 4000);
  scene.fog = new THREE.FogExp2(0xffffff, 1); // switches USE_FOG on; the maths is ours

  const names = { deck: [deckC, deckN, deckO], hull: [hullC, hullN, hullO], glass: [glassC, glassN, glassO], grid: [gridC, gridN, gridO], band: [bandC, bandN, bandO] };
  const [gltf, sky, lightMap, ...sets] = await Promise.all([
    new GLTFLoader().parseAsync(worldGlb.buffer.slice(worldGlb.byteOffset, worldGlb.byteOffset + worldGlb.byteLength), ''),
    loadTex(skyUrl, true, false), loadTex(lightmapUrl, true, false),
    ...Object.values(names).map(u => Promise.all(u.map(x => loadTex(x, false)))),
  ]);
  const tex = Object.fromEntries(Object.keys(names).map((k, i) => [k, sets[i]]));

  const dome = skyDome(sky);
  scene.add(dome);
  const envScene = new THREE.Scene();
  envScene.add(dome.clone());
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0, 0.1, 10).texture;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.86, 0.66), 8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.09;
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 320 });
  scene.add(sun, sun.target);

  // ---------------------------------------------------------------- materials, keyed by the names given in Blender
  const mats = {};
  lightMap.channel = 1;
  function dress(src, lit) {
    const key = src.name + (lit ? ':lm' : '');
    if (mats[key]) return mats[key];
    const set = src.name.split('_')[0];
    let m;
    if (set === 'glow' || set === 'tier') {
      m = new THREE.MeshBasicMaterial({ color: src.color.clone().multiplyScalar(set === 'tier' ? 1 : 4) });
    } else {
      m = new THREE.MeshStandardMaterial({ color: src.color, roughness: src.roughness, metalness: src.metalness });
      const t = tex[set];
      if (t) {
        [m.map, m.normalMap, m.roughnessMap] = t;
        m.metalnessMap = t[2];
        const facade = set === 'glass' || set === 'grid' || set === 'band';
        m.roughness = facade ? 1 : src.roughness * 1.6;
        m.metalness = facade ? 1 : src.metalness;
        if (!facade) m.metalnessMap = null;
        if (facade) m.envMapIntensity = 1.25;
      }
      if (lit) {
        // The bake already holds sky light, bounce and neon spill, so use it alone for diffuse and dim its reflections in the creases.
        m.lightMap = lightMap;
        m.lightMapIntensity = 4 * Math.PI;
        m.onBeforeCompile = s => {
          s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
            irradiance = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;
            radiance *= clamp(dot(texture2D(lightMap, vLightMapUv).rgb, vec3(2.2)), 0.05, 1.0);`);
        };
      }
    }
    m.name = src.name;
    return (mats[key] = m);
  }
  const models = {};
  for (const o of [...gltf.scene.children]) {
    models[o.name] = o;
    o.traverse(c => {
      if (!c.isMesh) return;
      c.material = dress(c.material, o.name === 'hub');
      c.castShadow = c.receiveShadow = !c.material.isMeshBasicMaterial;
    });
  }

  // ---------------------------------------------------------------- post
  // from level 2 on, frames go straight to the screen, for GPUs that can't draw to float buffers
  let level = startLevel;
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) level = Math.max(level, 2);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: level ? 0 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.24, 0.6, 2.1);
  composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, sunPos: { value: new THREE.Vector3() }, time: { value: 0 }, aspect: { value: 1 }, speed: { value: 0 }, fade: { value: 1 }, flash: { value: 0 }, exposure: { value: 0.62 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec3 sunPos; uniform float time, aspect, speed, fade, flash, exposure; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 aces(vec3 c) { // Stephen Hill's fit
        c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
      }
      void main() {
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        vec2 ca = c * r2 * (0.006 + 0.03 * speed);
        vec3 col = vec3(texture2D(tDiffuse, vUv + ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ca).b);
        if (speed > 0.01) {
          vec3 b = vec3(0.0);
          for (int i = 1; i <= 6; i++) b += texture2D(tDiffuse, vUv - c * float(i) * 0.012 * speed * smoothstep(0.02, 0.2, r2)).rgb;
          col = mix(col, b / 6.0, 0.8);
        }
        if (sunPos.z > 0.0) { // shafts: march towards the sun, keeping only sky-bright samples
          vec2 stp = (sunPos.xy - vUv) / 14.0; vec2 p = vUv + stp * hash(vUv + time); vec3 g = vec3(0.0); float w = 1.0;
          for (int i = 0; i < 13; i++) { vec3 s = texture2D(tDiffuse, clamp(p, 0.001, 0.999)).rgb; g += min(s, vec3(4.0)) * smoothstep(1.1, 2.6, max(s.r, s.g)) * w; w *= 0.93; p += stp; }
          col += g * vec3(1.0, 0.86, 0.66) * 0.013 * sunPos.z;
        }
        col = aces(col * exposure * 1.75);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, 1.22);
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.35);                                   // saturation
        col += (vec3(-0.012, 0.004, 0.020) * (1.0 - l) + vec3(0.020, 0.004, -0.030) * l); // teal shadows, warm lights
        col *= 1.0 - 0.75 * r2 * r2 * 2.2 - 0.22 * r2;
        col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
        col += (hash(vUv * 917.0 + fract(time)) - 0.5) * 0.018;
        gl_FragColor = vec4(mix(col, vec3(1.0), flash) * fade, 1.0);
      }`,
  });
  composer.addPass(grade);

  // ---------------------------------------------------------------- resolution follows the frame rate
  let scale = Math.min(devicePixelRatio, lite ? 1 : 1.5), slow = 0, fast = 0, auto = true;
  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(scale);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(scale);
    composer.setSize(w, h);
    grade.uniforms.aspect.value = w / h;
  }
  addEventListener('resize', resize);
  resize();
  function govern(dt) {
    if (!auto) return;
    slow = dt > 1 / 38 ? slow + dt : Math.max(0, slow - dt);
    fast = dt < 1 / 57 ? fast + dt : 0;
    if (slow > 1.5 && scale > 0.6) { scale = Math.max(0.6, scale * 0.85); slow = 0; resize(); }
    else if (slow > 3 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; bloom.enabled = true; slow = 0; }
    else if (fast > 12 && scale < Math.min(devicePixelRatio, lite ? 1.25 : 1.5)) { scale = Math.min(devicePixelRatio, lite ? 1.25 : 1.5, scale * 1.12); fast = 0; resize(); }
  }

  function setLevel(n) {
    level = n;
    if (n) for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = 0; t.dispose(); }
    renderer.toneMapping = n > 1 ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    renderer.toneMappingExposure = 0.65;
    sun.castShadow = n < 3;
    canvas.style.filter = n > 1 ? 'saturate(1.15) contrast(1.05)' : '';
  }
  setLevel(level);
  /** True when the frame just drawn is near-black or one flat colour. Grading tints an empty frame navy, so compare per channel. */
  function blank() {
    const gl = renderer.getContext(), px = new Uint8Array(4);
    const lo = [255, 255, 255], hi = [0, 0, 0];
    for (let i = 0; i < 24; i++) {
      gl.readPixels(Math.floor(gl.drawingBufferWidth * (0.08 + 0.84 * ((i * 0.618) % 1))), Math.floor(gl.drawingBufferHeight * (0.15 + 0.7 * i / 23)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], px[c]); hi[c] = Math.max(hi[c], px[c]); }
    }
    return Math.max(...hi) < 60 || Math.max(...hi.map((h, c) => h - lo[c])) < 20;
  }
  // read now: a lost context answers nothing
  const gl0 = renderer.getContext(), gpuInfo = gl0.getExtension('WEBGL_debug_renderer_info');
  const gpu = `${gpuInfo ? gl0.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL) : 'GPU name hidden'}. max texture ${gl0.getParameter(gl0.MAX_TEXTURE_SIZE)}`;
  let sinceCheck = 0, failed = false, seen = 'not checked yet';
  function report() {
    return [gpu, `quality ${level}`, `${canvas.width}x${canvas.height} on ${innerWidth}x${innerHeight}`, gl0.isContextLost() ? 'context lost' : `frame ${seen}`, ...problems].join('. ');
  }
  function fail() {
    if (failed) return;
    failed = true;
    const p = document.createElement('p');
    p.id = 'gfxfail';
    p.textContent = `This device can't draw the game. ${report()}`;
    document.body.append(p);
  }
  function selfTest(dt) { // must run in the same task as the draw, before the browser clears the buffer
    if (failed || renderer.getContext().isContextLost() || grade.uniforms.fade.value < 1 || grade.uniforms.flash.value > 0 || (sinceCheck += dt) < 1) return;
    sinceCheck = 0;
    seen = blank() ? 'blank' : 'ok';
    if (seen === 'ok') return;
    if (level < 3) return setLevel(level + 1);
    fail();
  }

  const v = new THREE.Vector3(), fwd = new THREE.Vector3();
  function render(dt, focus) {
    if (canvas.width !== Math.floor(innerWidth * scale) || canvas.height !== Math.floor(innerHeight * scale)) resize(); // some phones never fire resize
    govern(dt);
    dome.position.copy(camera.position);
    // snap the shadow frustum to texels so edges don't crawl as the focus moves
    const step = 104 / sun.shadow.mapSize.x * 4;
    v.set(Math.round(focus.x / step) * step, Math.round(focus.y / step) * step, Math.round(focus.z / step) * step);
    sun.target.position.copy(v);
    sun.position.copy(v).addScaledVector(SUN, 160);
    camera.updateMatrixWorld();
    camera.getWorldDirection(fwd);
    const face = fwd.dot(SUN);
    v.copy(camera.position).addScaledVector(SUN, 1000).project(camera);
    grade.uniforms.sunPos.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, THREE.MathUtils.smoothstep(face, 0.25, 0.8));
    grade.uniforms.time.value = (grade.uniforms.time.value + dt) % 10;
    if (level > 1) { renderer.render(scene, camera); canvas.style.opacity = grade.uniforms.fade.value; } else composer.render(dt);
    selfTest(dt);
  }
  return { get level() { return level; }, report, renderer, scene, camera, models, mats, tex, sun, look: grade.uniforms, render, fixScale(s) { auto = false; scale = s; resize(); } };
}

/** One InstancedMesh per material of a model, driven as a unit. */
export class Swarm {
  constructor(scene, model, count, { shadow = true, tint = null } = {}) {
    model.updateMatrixWorld(true);
    const inv = model.matrixWorld.clone().invert();
    this.parts = [];
    model.traverse(c => {
      if (!c.isMesh) return;
      const g = c.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
      const m = new THREE.InstancedMesh(g, c.material, count);
      m.castShadow = shadow && c.castShadow;
      m.receiveShadow = c.receiveShadow;
      m.frustumCulled = false;
      if (tint && tint.test(c.material.name)) { this.tinted = this.tinted || []; this.tinted.push(m); }
      this.parts.push(m);
      scene.add(m);
    });
    this.count = 0;
    this.max = count;
  }
  begin() { this.count = 0; }
  add(matrix, color) {
    if (this.count >= this.max) return;
    for (const p of this.parts) p.setMatrixAt(this.count, matrix);
    if (color) for (const p of this.tinted) p.setColorAt(this.count, color);
    this.count++;
  }
  end() {
    for (const p of this.parts) { p.count = this.count; p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; }
  }
}
