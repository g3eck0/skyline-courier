// Light that hangs in the air: the curtains in the doors to the alley.
import * as THREE from 'three';
import { GATES } from './layout.js';

export function createHolo(gfx) {
  const { scene, time } = gfx;
  const mat = (rgb, k, wire) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, wireframe: wire, blending: THREE.AdditiveBlending, uniforms: { t: time, c: { value: new THREE.Color(...rgb) }, k: { value: k } },
    vertexShader: 'varying vec3 w; varying vec2 u; void main() { u = uv; w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: 'varying vec3 w; varying vec2 u; uniform vec3 c; uniform float t, k; void main() { float s = 0.6 + 0.4 * sin(w.y * 150.0 - t * 5.0), sweep = smoothstep(0.92, 1.0, fract(w.y * 0.35 - t * 0.16)); gl_FragColor = vec4(c * k * (s + sweep * 1.6), 1.0); }',
  });
  const add = (g, m, p, o = scene) => { const x = new THREE.Mesh(g, m); x.position.set(...p); o.add(x); gfx.hideInMirror.push(x); return x; };
  for (const z of GATES) add(new THREE.PlaneGeometry(3.6, 2.95), mat([.16, .55, 1], .13), [-7.1, 1.48, z]).rotation.y = Math.PI / 2;
}
