// The building and the street never move, so while the camera is still they're drawn once into pictures (colour and depth) and only people, boxes,
// vehicles, machines and what the wet street reflects are drawn each frame. The pictures are renewed a slice at a time, so the light still follows the hour.
import * as THREE from 'three';

const SLICES = 12, EVERY = 1.5, SKY = 30;

export function createStill({ renderer, scene, camera, key, sky, mirror, wets }) {
  const plane = new THREE.PlaneGeometry(2, 2), tiny = new THREE.WebGLRenderTarget(1, 1), blind = new THREE.PerspectiveCamera(1, 1, .1, .2);
  blind.position.set(0, -500, 0); blind.rotation.x = -Math.PI / 2; blind.updateMatrixWorld();
  /** One view's picture. lit is as lit, dark is without the shadow lamp: where someone's shadow falls it's the dark one that shows. */
  function view(cam, shaded) {
    const target = depth => { const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth }); return t; };
    const pair = () => { const d = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); return { lit: target(d), dark: shaded ? target(d) : null }; };
    const mat = new THREE.ShaderMaterial({
      depthFunc: THREE.AlwaysDepth, fog: false, lights: shaded, defines: shaded ? { SHADED: 1 } : {},
      uniforms: THREE.UniformsUtils.merge([shaded ? THREE.UniformsLib.lights : {}, { tLit: { value: null }, tDark: { value: null }, tDepth: { value: null }, uBack: { value: new THREE.Matrix4() }, uLampM: { value: new THREE.Matrix4() } }]),
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        #include <common>
        #include <packing>
        #ifdef SHADED
          #include <shadowmap_pars_fragment>
        #endif
        uniform sampler2D tLit, tDark; uniform highp sampler2D tDepth; uniform mat4 uBack, uLampM;
        void main() {
          ivec2 at = ivec2(gl_FragCoord.xy); float d = texelFetch(tDepth, at, 0).r; vec3 c = texelFetch(tLit, at, 0).rgb;
          #if defined(SHADED) && NUM_SPOT_LIGHT_SHADOWS > 0
            vec4 w = uBack * vec4(gl_FragCoord.xy / vec2(textureSize(tLit, 0)) * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); SpotLightShadow s = spotLightShadows[0];
            if (d < 1.0) c = mix(texelFetch(tDark, at, 0).rgb, c, getShadow(spotShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, uLampM * vec4(w.xyz / w.w, 1.0)));
          #endif
          gl_FragColor = vec4(c, 1.0); gl_FragDepth = d;
        }`,
    });
    const quad = new THREE.Mesh(plane, mat); quad.frustumCulled = false; quad.renderOrder = -20; quad.visible = false; quad.receiveShadow = shaded; scene.add(quad);
    const v = { cam, quad, front: pair(), back: pair(),
      fit(w, h) { for (const p of [v.front, v.back]) { p.lit.setSize(w, h); p.dark?.setSize(w, h); } },
      swap() { [v.front, v.back] = [v.back, v.front]; const u = mat.uniforms; u.tLit.value = v.front.lit.texture; u.tDark.value = v.front.dark?.texture; u.tDepth.value = v.front.lit.depthTexture; u.uBack.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uLampM.value = key.shadow.matrix; } };
    return v;
  }
  const main = view(camera, true), puddles = view(mirror.cam, false), pose = new Float32Array(32), now = new Float32Array(32);
  let good = false, moved = false, step = 0, since = 0, drawn = -1, map = null, on = true;
  sky.layers.set(SKY);
  for (const o of scene.children) if (o.isLight) o.layers.enableAll();

  /** Draw one slice of everything that stays put into the spare pictures. */
  function slice(mirrored) {
    const auto = renderer.shadowMap.autoUpdate, clear = renderer.autoClear, live = key.shadow.map, power = key.intensity, shine = mirror.on.value;
    scene.matrixWorldAutoUpdate = false; key.shadow.map = map; mirror.on.value = 0; // the reflection is laid over the picture later
    if (step === 0) { // the shadows of the building itself, which nobody's own shadow map holds
      blind.layers.disableAll(); for (let i = 1; i <= SLICES; i++) blind.layers.enable(i);
      renderer.shadowMap.autoUpdate = true; renderer.setRenderTarget(tiny); renderer.render(scene, blind); map = key.shadow.map;
    }
    renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
    for (const v of mirrored ? [main, puddles] : [main]) {
      const mask = v.cam.layers.mask; v.cam.layers.set(step + 1); if (step === 0) v.cam.layers.enable(SKY); sky.position.copy(v.cam.position); for (const w of wets) w.visible = v === main;
      for (const t of [v.back.lit, v.back.dark]) { if (!t) continue; renderer.setRenderTarget(t); if (step === 0) renderer.clear(true, t === v.back.lit, false); key.intensity = t === v.back.dark ? 0 : power; renderer.render(scene, v.cam); }
      key.intensity = power; v.cam.layers.mask = mask;
    }
    for (const w of wets) w.visible = true; mirror.on.value = shine; renderer.setRenderTarget(null); key.shadow.map = live; renderer.shadowMap.autoUpdate = auto; renderer.autoClear = clear; scene.matrixWorldAutoUpdate = true;
  }
  return {
    main: main.quad, puddles: puddles.quad,
    /** These stay where they are until the next call. See-through and flickering things are always drawn live. */
    keep(roots) {
      let i = 0; for (const root of roots) root.traverse(m => { if (m.isMesh && !m.material.transparent && m.material.name !== 'glow_flick') m.layers.set(1 + i++ % SLICES); });
      good = false; step = 0;
    },
    /** Something that stays put was shown or hidden. */
    stale() { good = false; step = 0; },
    fit(w, h, mw, mh) { main.fit(w, h); puddles.fit(mw, mh); good = false; step = 0; },
    relight() { map?.dispose(); map = null; good = false; step = 0; },
    set on(v) { on = v; good = false; step = 0; },
    /** Before drawing: can the pictures stand in for the building this frame? */
    ready(flash) {
      camera.updateMatrixWorld(); now.set(camera.matrixWorld.elements); now.set(camera.projectionMatrix.elements, 16);
      moved = now.some((n, i) => n !== pose[i]); if (moved) { pose.set(now); good = false; step = 0; }
      if (flash) step = 0; // lightning lights up the haze, so that is drawn in full
      const use = on && good && !flash; for (const c of [camera, mirror.cam]) if (use) c.layers.set(0); else c.layers.enableAll();
      return use;
    },
    /** After drawing: renew a slice when it's time to. */
    renew(dt, hour, flash, mirrored) {
      since += dt; if (!on || flash || moved || good && !step && since < EVERY && Math.abs(hour - drawn) < .15) return;
      if (!step) drawn = hour;
      slice(mirrored); if (++step < SLICES) return;
      step = 0; since = 0; good = true; main.swap(); if (mirrored) puddles.swap();
    },
  };
}
