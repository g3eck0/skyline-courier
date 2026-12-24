# Night Shift

**[Play it in your browser](https://g3eck0.github.io/skyline-courier/)**

An incremental delivery-company game in a clean sci-fi port city. **This is a test build**. You start alone in a garage: accept a contract, watch it get dumped on your floor, choose what a courier should take and send it off. Later come lifting gear, staff, your own vehicles, a rack warehouse with goods lifts, standing orders for each dock and two floors of units.

Everything is in one self-contained file, `index.html`, which also opens straight from disk. It needs WebGL 2. Designed for a 1080p landscape screen with mouse, keyboard, gamepad or touch. "How it works" in the menu covers the rules and controls. Progress is kept in the browser's local storage, and in Supabase once that is set up.

## Working on it

    npm install
    npm run build    # src/ + assets/ -> index.html
    npm test         # rules, balance, and a check that no worker's body passes through a box

- `src/sim.js`: all the rules and tuning numbers, with no graphics code
- `src/layout.js`, `src/nav.js`: floor plan and path finding
- `src/body.js`, `src/worker.js`: how people stand, walk, lift and carry
- `src/stage.js`, `src/street.js`: everything on screen, kept in step with the rules
- `src/gfx.js`, `src/fx.js`, `src/decals.js`, `src/camera.js`: rendering, particles, signs, camera
- `src/ui.js`, `src/main.js`, `src/audio.js`: panels, input, sound (rain and thunder are recordings, see `assets/CREDITS.md`)

URL parameters: `?gfx=0` to `?gfx=2` force a quality level, `?fresh` ignores the saved game.

## Cloud saves

Run `supabase/schema.sql` in the Supabase SQL editor, then put the project URL and the publishable (anon) key in `src/config.js` and build. Never put the service_role or secret key there. With both left empty the game saves on the device only.

## Art

Models and baked light are generated in Blender 4.2:

    blender -b --factory-startup -P tools/textures.py -- TEXTURE_DIR assets
    blender -b --factory-startup -P tools/build_assets.py -- assets          # slow; add "quick" for a draft

Surface scans are from [ambientCG](https://ambientcg.com), all CC0: Asphalt031, Cardboard004, Concrete034, Concrete046, Concrete048, CorrugatedSteel007A, CorrugatedSteel009, Fabric061, Leather037, Metal009, PaintedMetal002, Plastic004. Fonts: Michroma and Saira, both SIL Open Font License.

The game that used to live here, Skyline Courier, is in the git history up to commit 4da7857.
