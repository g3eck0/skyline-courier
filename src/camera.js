// A slow film camera: drifts round the building, glides in when asked, takes its own shots at big moments.
import { Vector3, MathUtils } from 'three';

const { damp, clamp, lerp } = MathUtils, V = (x, y, z) => new Vector3(x, y, z);

/** The garage floor and docks, held still while people work. */
export const ROOM = { key: 'room', p: V(2.1, 1.4, -.6), dist: 17, yaw: .06, pitch: .22 };

export function createCamera(gfx, stage, sim) {
  const cam = gfx.camera, at = V(1.5, 2, -1), now = { yaw: .0, pitch: .24, dist: 30 }, goal = { yaw: 0, pitch: .24, zoom: 0 }, user = { yaw: 0, pitch: 0 }, look = V(0, 0, 0);
  let spot = null, near = 1, side = 0, sideNow = 0, t = 0, shot = null, cut = null, touched = 99, cinema = false, next = 0;
  const wide = () => { const s = sim.s.stage; return { at: V(2.1 + (s > 1 ? .8 : 0), 1.7 + s * 1.7 + (s > 1 ? 1.1 : 0), -.6), dist: 20.5 + s * 5.2 + (s > 1 ? 3 : 0) }; };
  /** Hold on a point for a few seconds, then go back. */
  const take = (p, dist, secs, yaw = 0, pitch = .2, hard = false) => { shot = { p, dist, left: secs, yaw, pitch }; if (hard) cut = true; };
  const list = [ // cinema mode rotates through these
    () => ({ p: V(16, 1.8, -4), dist: 11, yaw: -.35, pitch: .06 }), () => ({ p: V(-3.8, .8, -.5), dist: 9, yaw: .55, pitch: .28 }),
    () => ({ ...wide(), p: V(0, 9, -10), dist: 34, yaw: .3, pitch: .02 }), () => ({ p: V(2.4, 1, -2), dist: 8, yaw: -.6, pitch: .22 }), () => ({ p: V(9, 1.3, 0), dist: 10, yaw: -.75, pitch: .14 }), () => ({ p: wide().at, dist: wide().dist, yaw: 0, pitch: .2 }),
  ];
  return {
    goal, user, take, get cinema() { return cinema; }, set cinema(v) { cinema = v; next = 0; shot = null; },
    drag(dx, dy) { user.yaw = clamp(user.yaw - dx * .0032, -.85, .85); user.pitch = clamp(user.pitch + dy * .0026, -.2, .5); touched = 0; },
    /** Settle on something until told otherwise; null goes back to the whole building. */
    visit(v) { if (v?.key !== spot?.key) { near = 1; user.yaw = user.pitch = 0; } spot = v; }, skip() { shot = null; }, set side(v) { side = v; },
    zoom(d) { if (spot) { near = clamp(near * Math.exp(-1.3 * d), .6, Math.max(1, wide().dist / spot.dist)); shot = null; return; } goal.zoom = clamp(goal.zoom + d, 0, 1); touched = 0; if (shot) shot = null; },
    update(dt) {
      t += dt; touched += dt;
      if (cinema && (next -= dt) <= 0) { next = 8; const s = list[Math.floor(Math.random() * list.length)](); shot = { ...s, left: 8.2 }; cut = true; }
      const w = wide(), z = goal.zoom;
      let p, dist, yaw, pitch;
      if (shot) {
        p = shot.p; dist = shot.dist; yaw = shot.yaw + Math.sin(t * .22) * .10; pitch = shot.pitch; if ((shot.left -= dt) <= 0) shot = null;
      } else if (spot) {
        dist = spot.dist * near; p = V().copy(spot.p).lerp(w.at, clamp((dist - spot.dist) / Math.max(1, w.dist - spot.dist), 0, 1)); // zooming right out ends on the whole building
        yaw = spot.yaw + user.yaw + Math.sin(t * .13) * .03; pitch = spot.pitch + user.pitch;
      } else {
        p = w.at.clone().lerp(ROOM.p, z); p.x += Math.sin(t * .11) * .25 * (1 - z); dist = lerp(w.dist, 9, z ** .8); yaw = user.yaw + .06 + Math.sin(t * .09) * .075; pitch = .205 + user.pitch + Math.sin(t * .13) * .012;
      }
      const k = cut ? 1 : 1 - Math.exp(-(shot ? 1.7 : spot ? 4.5 : 3.2) * dt); cut = null;
      at.lerp(p, k); now.dist += (dist - now.dist) * k; now.yaw += (yaw - now.yaw) * k; now.pitch += (pitch - now.pitch) * k;
      const wideFix = Math.max(1, 1.72 / cam.aspect), d = now.dist * wideFix, c = Math.cos(now.pitch);
      cam.position.set(at.x + Math.sin(now.yaw) * c * d, Math.max(.35, at.y + Math.sin(now.pitch) * d), at.z + Math.cos(now.yaw) * c * d);
      const s = stage.shake.v; look.copy(at).add(V(Math.sin(t * 71) * s, Math.sin(t * 83) * s, 0)); cam.lookAt(look);
      sideNow += (side - sideNow) * (1 - Math.exp(-6 * dt)); cam.translateX(sideNow * d * .13 * Math.min(1, cam.aspect / 1.4)); // make room for the menu
      cam.position.x += Math.sin(t * .8) * .012; cam.position.y += Math.sin(t * 1.1) * .010;
    },
  };
}
