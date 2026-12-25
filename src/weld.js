// Joins the many small parts of a person, vehicle or machine into one body and one set of lights, so each takes two or three draws, not twenty.
// Colour, roughness, metalness and which surface it is travel with the vertices; the surfaces are layers of one texture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LAYERS = ['paint', 'steel', 'plastic', 'leather', 'cloth'], N = 512, PLAIN = LAYERS.length;

/** tex: name -> [colour, normal, roughness] */
export function createWelder(tex) {
  const skin = new Uint8Array(N * N * 4 * (PLAIN + 1)), relief = new Uint8Array(N * N * 4 * (PLAIN + 1)), canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
  const g = canvas.getContext('2d', { willReadFrequently: true }), read = t => { g.drawImage(t.image, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; };
  LAYERS.forEach((name, i) => { const [c, n, r] = tex[name].map(read), at = i * N * N * 4; skin.set(c, at); relief.set(n, at); for (let k = 0; k < N * N; k++) relief[at + k * 4 + 3] = r[k * 4 + 1]; }); // roughness rides along with the bumps
  for (let k = PLAIN * N * N * 4; k < skin.length; k += 4) { skin.fill(255, k, k + 4); relief[k] = relief[k + 1] = 128; relief[k + 2] = relief[k + 3] = 255; }
  const sheet = (data, space) => { const t = new THREE.DataArrayTexture(data, N, N, PLAIN + 1); t.colorSpace = space; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const uSkin = { value: sheet(skin, THREE.SRGBColorSpace) }, uRelief = { value: sheet(relief, THREE.NoColorSpace) };
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, map: blank, normalMap: blank, envMapIntensity: 1.15 }), light = new THREE.MeshBasicMaterial({ vertexColors: true });
  body.name = 'body'; light.name = 'glow';
  body.onBeforeCompile = s => {
    THREE.Material.prototype.onBeforeCompile(s); // the hour and the haze, which gfx.js gives every material
    Object.assign(s.uniforms, { uSkin, uRelief });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 wear; varying vec4 vWear;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uSkin, uRelief; varying vec4 vWear;')
      .replace('#include <map_fragment>', 'vec4 relief = texture(uRelief, vec3(vMapUv, vWear.z)); diffuseColor.rgb *= texture(uSkin, vec3(vMapUv, vWear.z)).rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vWear.x * relief.a;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vWear.y;')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = relief.xyz * 2.0 - 1.0; mapN.xy *= vWear.w; normal = normalize(tbn * mapN);');
  };
  body.customProgramCacheKey = () => 'body';

  const fill = (n, v) => { const a = new Float32Array(n * v.length); for (let i = 0; i < a.length; i++) a[i] = v[i % v.length]; return new THREE.BufferAttribute(a, v.length); };
  function join(list, mat) {
    const parts = {}; let at = 0;
    const geos = list.map(m => {
      const s = m.material, src = m.geometry, n = src.attributes.position.count, out = src.clone(), i = LAYERS.findIndex(k => s.map && tex[k][0] === s.map); parts[s.name] = [at, n, s.userData.tint || 1]; at += n;
      out.setAttribute('color', fill(n, s.color.toArray()));
      if (mat === body) { out.setAttribute('wear', fill(n, [s.roughness, s.metalness, i < 0 ? PLAIN : i, s.normalScale.x])); if (s.map) { const uv = fill(n, [0, 0]); for (let k = 0; k < n; k++) uv.setXY(k, src.attributes.uv.getX(k) * s.map.repeat.x, src.attributes.uv.getY(k) * s.map.repeat.y); out.setAttribute('uv', uv); } }
      return out;
    });
    const first = list[0], geo = mergeGeometries(geos), m = first.isSkinnedMesh ? new THREE.SkinnedMesh(geo, mat) : new THREE.Mesh(geo, mat);
    if (first.isSkinnedMesh) { m.bind(first.skeleton, first.bindMatrix); m.frustumCulled = false; }
    geo.userData.parts = parts; m.name = first.name; m.castShadow = m.receiveShadow = mat === body; return m;
  }
  const still = new THREE.Matrix4();
  return {
    /** Join what hangs side by side under o. Lights that flicker, screens, price tags and markings keep their own material. */
    weld(o) {
      const groups = []; o.traverse(p => { if (p.children.length > 1) groups.push(p); });
      for (const p of groups) for (const mat of [body, light]) {
        const list = p.children.filter(m => { m.updateMatrix(); const s = m.material; return m.isMesh && !m.children.length && m.matrix.equals(still) && !s.transparent && !s.lightMap && (mat === light ? s.isMeshBasicMaterial && !s.map && s.name !== 'glow_flick' : s.isMeshStandardMaterial && s.name !== 'tag' && (!s.map || LAYERS.some(k => tex[k][0] === s.map))); });
        if (list.length > 1) { const m = join(list, mat); p.remove(...list); p.add(m); }
      }
      return o;
    },
    /** Give the named parts of o their own colours. */
    recolour(o, colours) {
      o.traverse(m => {
        const parts = m.geometry?.userData.parts, names = parts && Object.keys(colours).filter(n => parts[n]); if (!names?.length) return;
        const src = m.geometry, geo = new THREE.BufferGeometry(), c = src.attributes.color.clone(); geo.setIndex(src.index); for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]); geo.userData.parts = parts;
        for (const n of names) { const [at, count, tint] = parts[n]; for (let i = at; i < at + count; i++) c.setXYZ(i, ...colours[n].map(v => v * tint)); }
        geo.setAttribute('color', c); m.geometry = geo;
      });
    },
  };
}
