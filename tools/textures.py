# Packs photo-scanned surfaces to webp and models two city facades, rendered flat to colour / normal / glow maps.
#   blender -b --factory-startup -P tools/textures.py -- TEXTURE_DIR OUT_DIR [name...]
# TEXTURE_DIR: ambientcg.com sets (all CC0), each 1K-JPG zip unpacked into a folder named after the asset, e.g. Metal009/.
import bpy, glob, random, sys, os
import numpy as np

SRC, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
# out name: (asset, contrast kept). Colour is stored grey: the material's own colour sets the hue.
SCANS = {'floor': ('Concrete034', 1.2), 'wall': ('Concrete048', .8), 'brick': ('Concrete046', 1.1), 'asphalt': ('Asphalt031', 1.0), 'corr': ('CorrugatedSteel009', .8), 'shutter': ('CorrugatedSteel007A', 1.0),
         'paint': ('PaintedMetal002', .13), 'steel': ('Metal009', 1.0), 'plastic': ('Plastic004', 1.0), 'cloth': ('Fabric061', 1.0), 'leather': ('Leather037', 1.0), 'card': ('Cardboard004', 1.0)}


def pack(name):
    src, keep = SCANS[name]
    for kind, tag in (('color', 'Color'), ('normal', 'NormalGL'), ('rough', 'Roughness')):
        img = bpy.data.images.load(glob.glob(f'{SRC}/{src}/*_{tag}.jpg')[0])
        img.scale(1024, 1024)
        px = np.empty(1024 * 1024 * 4, np.float32)
        img.pixels.foreach_get(px)
        if kind == 'color':
            rgb = px.reshape(-1, 4)
            g = rgb[:, :3] @ np.float32((.3, .5, .2))
            rgb[:, :3] = np.clip(.62 + (g / g.mean() - 1) * .62 * keep, .04, 1)[:, None]
        img = bpy.data.images.new('out', 1024, 1024, alpha=False)  # a grey JPEG can't be saved as webp directly
        img.pixels.foreach_set(px)
        img.file_format = 'WEBP'
        img.filepath_raw = f'{OUT}/{name}_{kind}.webp'
        img.save(quality=88 if kind == 'normal' else 82)
        print(name, kind, os.path.getsize(img.filepath_raw) // 1024, 'KB', flush=True)


def mat(name, rgb, emit=(0, 0, 0)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m['rgb'], m['emit'] = rgb, emit
    return m


def box(x, y, w, h, z0, z1, m, bevel=0):
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            cx, cy = x + w / 2 + ox * SIZE, y + h / 2 + oy * SIZE
            if abs(cx - SIZE / 2) > SIZE * .5 + w / 2 or abs(cy - SIZE / 2) > SIZE * .5 + h / 2:
                continue
            me = CUBE.copy()
            o = bpy.data.objects.new('b', me)
            o.location, o.scale = (cx, cy, (z0 + z1) / 2), (w, h, z1 - z0)
            me.materials.append(m)
            bpy.context.scene.collection.objects.link(o)


def render(name):
    s = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale, cam.location = 'ORTHO', SIZE, (SIZE / 2, SIZE / 2, 20)
    s.collection.objects.link(cam)
    s.camera = cam
    for kind in ('color', 'normal', 'glow'):
        for m in bpy.data.materials:
            if 'rgb' not in m:
                continue
            t = m.node_tree
            t.nodes.clear()
            N, L = t.nodes.new, t.links.new
            out, em = N('ShaderNodeOutputMaterial'), N('ShaderNodeEmission')
            L(em.outputs[0], out.inputs[0])
            geo = N('ShaderNodeNewGeometry')
            if kind == 'normal':
                n = N('ShaderNodeVectorMath')
                n.operation = 'MULTIPLY_ADD'
                n.inputs[1].default_value = n.inputs[2].default_value = (.5, .5, .5)
                L(geo.outputs['Normal'], n.inputs[0]); L(n.outputs[0], em.inputs[0])
            elif kind == 'color':  # grime runs down the wall and gathers in the corners
                ao, noise, mp, mul = N('ShaderNodeAmbientOcclusion'), N('ShaderNodeTexNoise'), N('ShaderNodeMapping'), N('ShaderNodeMix')
                ao.inputs['Distance'].default_value = 1.2
                ao.inputs['Color'].default_value = (*m['rgb'], 1)
                mp.inputs['Scale'].default_value = (1.5, .25, 1)
                noise.inputs['Detail'].default_value = 8
                L(geo.outputs['Position'], mp.inputs[0]); L(mp.outputs[0], noise.inputs['Vector'])
                mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
                mul.inputs[0].default_value = .8
                L(ao.outputs['Color'], mul.inputs[6]); L(noise.outputs['Fac'], mul.inputs[7]); L(mul.outputs[2], em.inputs[0])
                em.inputs[1].default_value = 1.6
            else:  # rooms are brighter near the ceiling, with furniture shadows
                noise, mp, mul = N('ShaderNodeTexNoise'), N('ShaderNodeMapping'), N('ShaderNodeMix')
                mp.inputs['Scale'].default_value = (2.2, 1.1, 1)
                L(geo.outputs['Position'], mp.inputs[0]); L(mp.outputs[0], noise.inputs['Vector'])
                mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
                mul.inputs[0].default_value = .9
                mul.inputs[6].default_value = (*m['emit'], 1)
                L(noise.outputs['Fac'], mul.inputs[7]); L(mul.outputs[2], em.inputs[0])
                em.inputs[1].default_value = 1.7
        s.view_settings.view_transform = 'Raw' if kind == 'normal' else 'Standard'
        s.render.image_settings.quality = 90 if kind == 'normal' else 84
        s.render.filepath = f'{OUT}/{name}_{kind}.webp'
        bpy.ops.render.render(write_still=True)
        print('wrote', s.render.filepath, os.path.getsize(s.render.filepath) // 1024, 'KB', flush=True)


LIT = [(1, .62, .28), (1, .78, .5), (.62, .86, 1), (.75, .92, 1), (.9, .96, 1), (1, .88, .7)]


def windows():
    dark = [mat(f'd{i}', (.03 + i * .02, .04 + i * .02, .06 + i * .02)) for i in range(3)]
    lit = [mat(f'l{i}', (.1, .1, .1), c) for i, c in enumerate(LIT)]
    return lambda p: random.choice(lit) if random.random() < p else random.choice(dark)


def tenement():
    """24 m of stacked flats: recessed windows, sills, air conditioners, pipes and cables."""
    pane, wall, trim, ac, pipe, dk = windows(), mat('wall', (.42, .47, .55)), mat('trim', (.60, .65, .73)), mat('ac', (.42, .42, .40)), mat('pipe', (.24, .14, .10)), mat('dk', (.05, .05, .06))
    strip = mat('strip', (.2, .3, .35), (.35, .85, 1))
    c = SIZE / 8
    box(0, 0, SIZE, SIZE, -.7, -.6, dk)
    for j in range(8):
        box(0, j * c, SIZE, c * .34, -.6, 0, wall)
        box(0, j * c + c * .3, SIZE, .12, 0, .14, trim)
        for i in range(8):
            box(i * c, j * c, c * .22, c, -.6, 0, wall)
            a = random.choice((.3, .5, .5, .7))
            box(i * c + c * .22, j * c + c * .34, c * .78 * a, c * .66, -.42, -.4, pane(.34))
            box(i * c + c * (.22 + .78 * a), j * c + c * .34, c * .78 * (1 - a), c * .66, -.42, -.4, pane(.34))
            box(i * c + c * (.22 + .78 * a) - .04, j * c + c * .34, .08, c * .66, -.4, -.3, trim)
            if random.random() < .42:
                x, y = i * c + c * random.uniform(.3, .6), j * c + c * .02
                box(x, y, .95, .62, 0, .5, ac); box(x + .08, y + .08, .5, .46, .5, .53, dk)
    for x in (2.1, 10.9, 17.2):
        box(x, 0, .16, SIZE, 0, .22, pipe); box(x + .28, 0, .09, SIZE, 0, .14, trim)
    box(14.55, 0, .1, SIZE, 0, .2, strip)


def tower():
    """24 m of office curtain wall: ribbon windows, fins, lit floors."""
    pane, wall, fin, dk = windows(), mat('wall', (.50, .55, .63)), mat('fin', (.66, .71, .78)), mat('dk', (.04, .04, .05))
    strip = mat('strip', (.2, .3, .35), (.35, .85, 1))
    c = SIZE / 6
    box(0, 0, SIZE, SIZE, -.6, -.5, dk)
    for j in range(6):
        box(0, j * c, SIZE, c * .3, -.5, 0, wall)
        on, x = random.choice((.08, .2, .75)), 0
        while x < SIZE - .01:
            w = min(random.choice((1, 1.5, 2)), SIZE - x)
            box(x, j * c + c * .3, w, c * .7, -.4, -.35, pane(on)); box(x - .04, j * c + c * .3, .08, c * .7, -.35, -.2, fin)
            x += w
    for x in (0, 8, 16):
        box(x - .25, 0, .5, SIZE, -.4, .4, fin)
    box(7.96, 0, .08, SIZE, .4, .45, strip)


os.makedirs(OUT, exist_ok=True)
for n in SCANS:
    if not ONLY or n in ONLY:
        pack(n)
SIZE = 24
for n, f in (('flats', tenement), ('tower', tower)):
    if ONLY and n not in ONLY:
        continue
    random.seed(11)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine, s.cycles.samples, s.cycles.use_denoising = 'CYCLES', 24, False
    s.render.resolution_x = s.render.resolution_y = 2048
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.file_format = 'WEBP'
    bpy.ops.mesh.primitive_cube_add(size=1)
    CUBE = bpy.context.object.data
    bpy.data.objects.remove(bpy.context.object)
    f()
    render(n)
