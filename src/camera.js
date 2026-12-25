// A model-maker's view: from the front right, down a long lens, so the building reads as an isometric cutaway. Cinema mode keeps the film camera.
import { Vector3, MathUtils } from 'three';
import { FLOOR_H, floorsOf } from './layout.js';

const { clamp, lerp } = MathUtils, V = (x, y, z) => new Vector3(x, y, z), LENS = 15, FILM = 32;

export function createCamera(gfx, stage, sim) {
  const cam = gfx.camera, at = V(1.5, 2, -1), now = { yaw: .0, pitch: .24, dist: 30 }, goal = { yaw: 0, pitch: .24, zoom: 0 }, user = { yaw: 0, pitch: 0 }, look = V(0, 0, 0);
  const focus = V(2.1, 1.4, -.6); let t = 0, shot = null, cut = true, cinema = false, next = 0;
  /** One of your own may have to wait on the street: its dock takes hired vehicles too, or it's there already. */
  const lends = () => sim.s.fleet.some(f => f.wait !== undefined || sim.s.rules[f.bay]?.on && sim.s.rules[f.bay].call);
  /** The whole floor being looked at, vehicles and all. */
  const wide = () => { const f = Math.min(stage.view, floorsOf(sim)), more = Math.max(lends() ? 4.5 : 0, sim.s.yard - 3); return { at: f ? V(1.2, f * FLOOR_H + .8, -1.2) : V(3.0, 1.9, -.8 + 1.4 * more), dist: f ? 55 : 57 + 6 * more }; }; // steps back for docks on the forecourt, and for the spaces on the street
  /** Hold on a point for a few seconds, then go back. */
  const take = (p, dist, secs, yaw = 0, pitch = .2, hard = false) => { shot = { p, dist, left: secs, yaw, pitch }; if (hard) cut = true; };
  const all = () => { const n = floorsOf(sim); return { p: V(2.6, n * 1.75, -.6), dist: 16 + n * 5.4 }; };
  const list = [ // cinema mode rotates through these
    () => ({ p: V(16, 1.8, -4), dist: 11, yaw: -.35, pitch: .06 }), () => ({ p: V(-3.8, .8, -.5), dist: 9, yaw: .55, pitch: .28 }),
    () => ({ ...all(), p: V(0, 9, -10), dist: 34, yaw: .3, pitch: .02 }), () => ({ p: V(2.4, 1, -2), dist: 8, yaw: -.6, pitch: .22 }), () => ({ p: V(9, 1.3, 0), dist: 10, yaw: -.75, pitch: .14 }), () => ({ ...all(), yaw: 0, pitch: .2 }), () => ({ ...all(), yaw: .5, pitch: .3 }),
  ];
  return {
    goal, user, take, get cinema() { return cinema; }, set cinema(v) { if (cinema !== v) cut = true; cinema = v; next = 0; shot = null; },
    drag(dx, dy) { user.yaw = clamp(user.yaw - dx * .0032, -.75, .6); user.pitch = clamp(user.pitch + dy * .0026, -.3, .45); },
    /** Where zooming in leads: the cursor's item. The view never moves in by itself. */
    set focus(c) { focus.copy(c); }, skip() { shot = null; },
    /** How far across the screen a point is, 0 to 1. */
    across(c) { return (look.copy(c).project(cam).x + 1) / 2; },
    zoom(d) { goal.zoom = clamp(goal.zoom + d, 0, 1); shot = null; },
    update(dt) {
      t += dt;
      if (cinema && (next -= dt) <= 0) { next = 8; const s = list[Math.floor(Math.random() * list.length)](); shot = { ...s, left: 8.2 }; cut = true; }
      const w = wide(), z = goal.zoom, film = !!shot; let p, dist, yaw, pitch;
      if (shot) {
        p = shot.p; dist = shot.dist; yaw = shot.yaw + Math.sin(t * .22) * .10; pitch = shot.pitch; if ((shot.left -= dt) <= 0) shot = null;
      } else { p = w.at.clone().lerp(focus, z); dist = lerp(w.dist, 24, z ** .8); yaw = .70 + user.yaw; pitch = .60 + user.pitch; }
      const near = at.distanceTo(p) + Math.abs(dist - now.dist) < .01 && Math.abs(yaw - now.yaw) + Math.abs(pitch - now.pitch) < 2e-4; // comes to a real stop, so the building needn't be drawn again
      const k = cut || near && !film ? 1 : 1 - Math.exp(-(shot ? 1.7 : 4.5) * dt); cut = false;
      at.lerp(p, k); now.dist += (dist - now.dist) * k; now.yaw += (yaw - now.yaw) * k; now.pitch += (pitch - now.pitch) * k;
      const fov = film ? FILM : LENS; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
      const wideFix = Math.max(1, 1.72 / cam.aspect), d = now.dist * wideFix, c = Math.cos(now.pitch); gfx.near.value = film ? 14 : d + 4;
      cam.position.set(at.x + Math.sin(now.yaw) * c * d, Math.max(.35, at.y + Math.sin(now.pitch) * d), at.z + Math.cos(now.yaw) * c * d);
      cam.lookAt(look.copy(at)); const s = stage.shake.v / (2 * d * Math.tan(cam.fov * Math.PI / 360)); gfx.look.shift.value.set(Math.sin(t * 71) * s / cam.aspect, Math.sin(t * 83) * s); // the picture shakes, not the camera
      if (film) { cam.position.x += Math.sin(t * .8) * .012; cam.position.y += Math.sin(t * 1.1) * .010; }
      gfx.lampAt(film ? 0 : Math.min(stage.view, floorsOf(sim)) * FLOOR_H);
    },
  };
}
