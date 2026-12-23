// Light that hangs in the air: a route globe, a parcel over the yard and the curtain in the alley door.
import * as THREE from 'three';

export function createHolo(gfx) {
  const { scene, time } = gfx, spin = [];
  const mat = (rgb, k, wire) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, wireframe: wire, blending: THREE.AdditiveBlending, uniforms: { t: time, c: { value: new THREE.Color(...rgb) }, k: { value: k } },
    vertexShader: 'varying vec3 w; varying vec2 u; void main() { u = uv; w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: 'varying vec3 w; varying vec2 u; uniform vec3 c; uniform float t, k; void main() { float s = 0.6 + 0.4 * sin(w.y * 150.0 - t * 5.0), sweep = smoothstep(0.92, 1.0, fract(w.y * 0.35 - t * 0.16)); gl_FragColor = vec4(c * k * (s + sweep * 1.6), 1.0); }',
  });
  const add = (g, m, p, o = scene) => { const x = new THREE.Mesh(g, m); x.position.set(...p); o.add(x); gfx.hideInMirror.push(x); return x; };
  const globe = (x, y, z, r, rgb) => {
    const o = new THREE.Group(); o.position.set(x, y, z); scene.add(o); spin.push([o, .35]);
    add(new THREE.IcosahedronGeometry(r, 3), mat(rgb, .32, true), [0, 0, 0], o); add(new THREE.SphereGeometry(r * .97, 32, 20), mat(rgb, .07), [0, 0, 0], o);
    for (let i = 0; i < 4; i++) { const a = add(new THREE.TorusGeometry(r * (1.12 + i * .07), r * .008, 6, 60, 2 + i), mat(i % 2 ? [1, .45, .12] : rgb, 1.5), [0, 0, 0], o); a.rotation.set(1.2 + i * .5, i * 1.3, 0); }
    add(new THREE.ConeGeometry(r * .8, r * 1.5, 32, 1, true), mat(rgb, .05), [x, y - r * 1.55, z]).rotation.x = Math.PI;
  };
  globe(6.05, 2.35, -3.95, .42, [.25, .8, 1]);
  globe(10.4, 5.4, -6.6, 1.15, [.25, .8, 1]);
  const door = add(new THREE.PlaneGeometry(3.6, 2.95), mat([.16, .55, 1], .13), [-7.1, 1.48, -.3]); door.rotation.y = Math.PI / 2;
  return { update(dt) { for (const [o, v] of spin) o.rotation.y += v * dt; } };
}
