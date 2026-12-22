# Models tileable sci-fi panels and building facades, then renders them flat into colour / normal / ORM maps. Also grades the sky.
#   blender -b --factory-startup -P tools/textures.py -- TEXTURE_DIR OUT_DIR [name...]
# TEXTURE_DIR (all CC0): Concrete034/ and Metal046A/ (1K-JPG) from ambientcg.com,
# sky4k.hdr = kloofendal_48d_partly_cloudy_puresky (4k) from polyhaven.com.
import bpy, math, random, sys, os
import numpy as np

SRC, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
RES = 1024
scene = bpy.context.scene


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 24
    s.cycles.use_denoising = False
    s.cycles.filter_width = 1.0
    s.render.resolution_x = s.render.resolution_y = RES
    s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format = 'WEBP'
    return s


def mat(name, rgb, rough, metal, grime=.35):
    """Stores albedo / roughness / metalness as attributes on the material; passes() turns them into emission."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m['rgb'], m['rough'], m['metal'], m['grime'] = rgb, rough, metal, grime
    return m


def box(x, y, w, h, z0, z1, m, bevel=.02):
    """Axis-aligned slab, repeated across the tile edges so the result wraps."""
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            cx, cy = x + w / 2 + ox * SIZE, y + h / 2 + oy * SIZE
            if abs(cx - SIZE / 2) > SIZE * .5 + w / 2 + .5 or abs(cy - SIZE / 2) > SIZE * .5 + h / 2 + .5:
                continue
            bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, (z0 + z1) / 2))
            o = bpy.context.object
            o.scale = (w, h, z1 - z0)
            bpy.ops.object.transform_apply(location=False, rotation=False)
            o.data.materials.append(m)
            if bevel:
                b = o.modifiers.new('b', 'BEVEL')
                b.width, b.segments = bevel, 2


def disc(x, y, r, z0, z1, m, n=16):
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            cx, cy = x + ox * SIZE, y + oy * SIZE
            if -r <= cx <= SIZE + r and -r <= cy <= SIZE + r:
                bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=z1 - z0, vertices=n, location=(cx, cy, (z0 + z1) / 2))
                bpy.context.object.data.materials.append(m)


def passes(name):
    s = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', SIZE
    cam.location = (SIZE / 2, SIZE / 2, 20)
    s.collection.objects.link(cam)
    s.camera = cam
    for kind in ('color', 'normal', 'orm'):
        for m in bpy.data.materials:
            if 'rgb' not in m:
                continue
            t = m.node_tree
            t.nodes.clear()
            N = t.nodes.new
            L = t.links.new
            out, em = N('ShaderNodeOutputMaterial'), N('ShaderNodeEmission')
            L(em.outputs[0], out.inputs[0])
            geo = N('ShaderNodeNewGeometry')
            scale = N('ShaderNodeVectorMath')
            scale.operation = 'SCALE'
            scale.inputs['Scale'].default_value = 1 / SIZE * TEXREP
            L(geo.outputs['Position'], scale.inputs[0])
            if kind == 'normal':
                n = N('ShaderNodeVectorMath')
                n.operation = 'MULTIPLY_ADD'
                n.inputs[1].default_value = n.inputs[2].default_value = (.5, .5, .5)
                L(geo.outputs['Normal'], n.inputs[0])
                L(n.outputs[0], em.inputs[0])
                continue
            ao = N('ShaderNodeAmbientOcclusion')
            ao.inputs['Distance'].default_value = AO
            ao.samples = 16
            img = N('ShaderNodeTexImage')
            src = 'Metal046A' if m['metal'] > .5 else 'Concrete034'
            f = 'Color' if kind == 'color' else 'Roughness'
            img.image = bpy.data.images.load(f'{SRC}/{src}/{src}_1K-JPG_{f}.jpg', check_existing=True)
            img.image.colorspace_settings.name = 'Non-Color'
            L(scale.outputs[0], img.inputs[0])
            # grime = photographic variation around the texture's own mean, mixed in by m.grime
            avg = np.empty(len(img.image.pixels), np.float32)
            img.image.pixels.foreach_get(avg)
            mean = float(avg.reshape(-1, 4)[:, 0].mean())
            g = N('ShaderNodeMapRange')
            g.clamp = False
            g.inputs['From Min'].default_value, g.inputs['From Max'].default_value = 0, mean * 2
            k = m['grime'] * 2
            g.inputs['To Min'].default_value, g.inputs['To Max'].default_value = 1 - k, 1 + k
            L(img.outputs[0], g.inputs[0])
            comb = N('ShaderNodeCombineColor')
            if kind == 'color':
                edge = N('ShaderNodeMath')  # darker creases read as dirt in the seams
                edge.operation = 'MULTIPLY_ADD'
                edge.inputs[1].default_value, edge.inputs[2].default_value = .45, .55
                L(ao.outputs['AO'], edge.inputs[0])
                mul = N('ShaderNodeMath')
                mul.operation = 'MULTIPLY'
                L(edge.outputs[0], mul.inputs[0])
                L(g.outputs[0], mul.inputs[1])
                for i in range(3):
                    c = N('ShaderNodeMath')
                    c.operation = 'MULTIPLY'
                    c.inputs[1].default_value = m['rgb'][i]
                    L(mul.outputs[0], c.inputs[0])
                    L(c.outputs[0], comb.inputs[i])
            else:
                L(ao.outputs['AO'], comb.inputs[0])
                r = N('ShaderNodeMath')
                r.operation = 'MULTIPLY'
                r.inputs[1].default_value = m['rough']
                L(g.outputs[0], r.inputs[0])
                L(r.outputs[0], comb.inputs[1])
                comb.inputs[2].default_value = m['metal']
            L(comb.outputs[0], em.inputs[0])
        s.render.image_settings.quality = 92 if kind == 'normal' else 82
        s.render.filepath = f'{OUT}/{name}_{kind}.webp'
        bpy.ops.render.render(write_still=True)
        print('wrote', s.render.filepath, flush=True)


def deck():
    """4 m of floor plating: staggered plates, bolts, tread strips, a cable channel."""
    plate, tread, dark = mat('plate', (.62, .63, .64), .62, 0, .5), mat('tread', (.44, .45, .47), .5, 0, .4), mat('dark', (.2, .21, .23), .6, 0)
    box(0, 0, 4, 4, -.2, -.05, dark, 0)
    for x, y, w, h in ((0, 0, 2, 1.5), (2, 0, 1.2, 1.5), (3.2, 0, .8, 1.5), (0, 1.5, 1.3, 1.0), (1.3, 1.5, 2.7, 1.0), (0, 2.5, 2.4, 1.5), (2.4, 2.5, 1.6, 1.5)):
        z = random.uniform(0, .012)
        box(x + .015, y + .015, w - .03, h - .03, -.1, z, plate, .018)
        for bx in (x + .12, x + w - .12):
            for by in (y + .12, y + h - .12):
                disc(bx, by, .035, z, z + .012, dark, 12)
    for i in range(9):
        box(1.55 + i * .26, 1.72, .12, .56, 0, .02, tread, .01)
    box(3.35, .2, .5, 1.1, 0, .015, tread, .01)
    for i in range(7):
        box(3.4, .28 + i * .145, .4, .05, .01, .03, dark, .005)


def hull():
    """4 m of tower cladding: big smooth plates with inset hatches, vents and ribs."""
    a, b, dark = mat('a', (.78, .78, .77), .48, 0, .3), mat('b', (.64, .65, .66), .5, 0, .3), mat('dark', (.26, .28, .31), .5, 0)
    box(0, 0, 4, 4, -.3, -.08, dark, 0)
    for x, y, w, h, m in ((0, 0, 1.6, 2.6, a), (1.6, 0, 2.4, 1.1, a), (1.6, 1.1, .9, 1.5, b), (2.5, 1.1, 1.5, 1.5, a), (0, 2.6, 2.8, 1.4, a), (2.8, 2.6, 1.2, 1.4, b)):
        box(x + .02, y + .02, w - .04, h - .04, -.2, 0, m, .035)
    box(.3, .4, 1.0, .7, 0, .035, b, .03)
    for i in range(6):
        box(1.75, 1.3 + i * .19, .6, .09, 0, .04, dark, .015)
    box(2.7, 1.35, 1.1, .9, 0, .03, a, .025)
    box(2.85, 1.5, .3, .6, .02, .05, dark, .01)
    box(.25, 2.85, 1.9, .1, 0, .045, b, .02)
    box(.25, 3.05, 1.2, .06, 0, .03, dark, .01)
    for p in ((.1, .12), (1.48, .12), (.1, 2.45), (1.48, 2.45), (1.75, .15), (3.85, .15), (3.85, .95), (2.65, 3.85), (2.95, 2.75), (3.85, 3.85)):
        disc(*p, .03, 0, .015, dark, 10)


def glassy(m_glass=(.10, .16, .2)):
    # a few glass tones stand in for blinds, reflections and lit rooms
    return [mat(f'g{i}', tuple(c * k for c in m_glass), r, .85, .08) for i, (k, r) in enumerate(((1, .06), (1.5, .08), (.7, .05), (2.6, .2)))]


def facade_glass():
    g, fr, sp = glassy(), mat('frame', (.52, .55, .58), .4, 0, .2), mat('span', (.2, .26, .3), .25, 0, .2)
    n = 8
    c = SIZE / n
    for i in range(n):
        for j in range(n):
            box(i * c, j * c + c * .22, c, c * .78, -.1, 0, random.choices(g, (6, 3, 3, 1))[0], 0)
            box(i * c, j * c, c, c * .22, -.1, .03, sp, 0)
        box(i * c - .05, 0, .1, SIZE, 0, .22, fr, .02)
    for j in range(n):
        box(0, j * c - .06, SIZE, .12, 0, .16, fr, .02)


def facade_grid():
    g, wall, sill = glassy((.12, .16, .2)), mat('wall', (.66, .64, .61), .8, 0, .45), mat('sill', (.5, .5, .5), .7, 0)
    n = 8
    c = SIZE / n
    box(0, 0, SIZE, SIZE, -.6, -.5, wall, 0)
    for i in range(n):
        for j in range(n):
            box(i * c, j * c, c, c, -.5, -.4, random.choices(g, (6, 3, 3, 2))[0], 0)
            box(i * c + c * .5 - .03, j * c, .06, c, -.4, -.33, sill, 0)
            box(i * c + .25, j * c + .26, c - .5, .14, -.4, .08, sill, .02)
        box(i * c - .3, 0, .6, SIZE, -.5, .05, wall, .03)
    for j in range(n):
        box(0, j * c - .35, SIZE, .7, -.5, 0, wall, .03)


def facade_band():
    g, wall, fin = glassy((.09, .15, .19)), mat('wall', (.74, .75, .76), .5, 0, .25), mat('fin', (.3, .33, .36), .4, 0)
    n = 6
    c = SIZE / n
    for j in range(n):
        x = 0
        while x < SIZE - .01:
            w = min(random.choice((1.6, 2.1, 3.2)), SIZE - x)
            box(x, j * c + c * .4, w, c * .6, -.45, -.35, random.choices(g, (6, 3, 3, 1))[0], 0)
            box(x - .04, j * c + c * .4, .08, c * .6, -.35, -.25, fin, 0)
            x += w
        box(0, j * c, SIZE, c * .4, -.45, .1, wall, .05)
        box(0, j * c + c * .17, SIZE, .07, .08, .14, fin, .01)
    for x in (0, SIZE / 2):
        box(x - .35, 0, .7, SIZE, -.4, .3, wall, .06)


def sky():
    """4k upper hemisphere, linear light divided by RANGE so the clouds keep their highlights in 8 bits."""
    RANGE = 3.0
    img = bpy.data.images.load(f'{SRC}/sky4k.hdr')
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    lum = px[..., :3].sum(-1)
    # sun = brightest texel; world.js needs its direction
    y, x = np.unravel_index(lum.argmax(), lum.shape)
    print('SUN elevation deg', (y + .5) / h * 180 - 90, 'u', (x + .5) / w)
    top = px[h // 2:, :, :3]
    print('mean sky', top.mean((0, 1)), 'median', np.median(top, (0, 1)), 'p99', np.percentile(top, 99))
    lin = np.clip(top / RANGE, 0, 1)
    srgb = np.where(lin < .0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - .055)
    out = bpy.data.images.new('sky', w, h // 2, alpha=False)
    out.pixels.foreach_set(np.dstack([srgb, np.ones(srgb.shape[:2])]).astype(np.float32).ravel())
    out.file_format = 'WEBP'
    out.filepath_raw = f'{OUT}/sky.webp'
    out.save(quality=88)


TILES = {'deck': (deck, 4, 1, .25), 'hull': (hull, 4, 1, .3), 'glass': (facade_glass, 24, 2, .8), 'grid': (facade_grid, 24, 2, 1.0), 'band': (facade_band, 24, 2, 1.0)}
os.makedirs(OUT, exist_ok=True)
for name, (build, SIZE, TEXREP, AO) in TILES.items():
    if ONLY and name not in ONLY:
        continue
    random.seed(7)
    reset()
    build()
    passes(name)
if not ONLY or 'sky' in ONLY:
    sky()
