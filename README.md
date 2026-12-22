# Skyline Courier

**[Play it in your browser](https://g3eck0.github.io/skyline-courier/)**

A third-person logistics game on top of Neo-Strata Hub 09. Everything is in one self-contained file, `index.html`, which also opens straight from disk. It needs WebGL 2.

Six campaign shifts, a high-stakes Corporate Blitz, and an endless Sandbox for tuning the floor plan. "How to play" in the menu covers the rules and controls. Progress is kept in the browser's local storage.

## Working on it

    npm install
    npm run build    # src/ + assets/ -> index.html
    npm test         # simulation rules, balance and walkability

- `src/sim.js`: all the rules and tuning numbers, with no graphics code
- `src/layout.js`: floor plan and walkable areas
- `src/world.js`, `src/gfx.js`, `src/hero.js`: scene, rendering, courier animation
- `src/main.js`: input, camera, flying, trailer, game modes
- `src/ui.js`, `src/audio.js`: HUD, menus, synthesised sound

URL parameters: `?menu` skips the trailer, `?test` exposes `window.game`, and `?gfx=0` to `?gfx=3` force a quality level (0 desktop, 1 phone, 2 no post-processing, 3 no shadows).

## Art

All models, panel textures and the depot's lightmap are generated in Blender 4.2:

    blender -b --factory-startup -P tools/textures.py -- TEXTURE_DIR assets        # about 7 minutes on 4 cores
    blender -b --factory-startup -P tools/build_assets.py -- TEXTURE_DIR assets    # about 10 minutes; needs only sky4k.hdr

Sources: Concrete034 and Metal046A from [ambientCG](https://ambientcg.com) and the sky kloofendal_48d_partly_cloudy_puresky from [Poly Haven](https://polyhaven.com), all CC0. Font: Rajdhani, SIL Open Font License.
