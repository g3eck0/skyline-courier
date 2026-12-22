# Models every asset in the game, bakes the depot's global illumination, exports assets/world.glb + assets/lightmap.webp.
#   blender -b --factory-startup -P tools/build_assets.py -- TEXTURE_DIR OUT_DIR [nobake]
# Blender axes: x east, y north, z up, metres. Vehicles and the courier face -y, which glTF turns into three.js +z.
# Keep SOCKETS and the walkable areas in step with src/layout.js.
import bpy, bmesh, math, random, sys
import numpy as np
from mathutils import Matrix, Vector
from math import pi, sin, cos, radians as rad

SRC, OUT, *FLAGS = sys.argv[sys.argv.index('--') + 1:]
random.seed(9)
T = Vector((0, 40, 0))                         # tower axis
SOCKETS = dict(A=(-17, 0, 0), B=(17, 0, 0), C=(-17, -19, -1.6), D=(17, -19, -1.6), E=(0, -36.5, -2), F=(-41, 24, 1))
SPINE = (4.5, -24, 10.36)                         # half width, south end, north end
SUN_AZ, SUN_EL, SKY_TURN = rad(-140), rad(47.86), rad(105.8)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# name: (rgb, roughness, metalness, emission strength). The part before '_' picks the texture set in world.js.
MATS = {
    'deck': ((.62, .63, .65), .6, 0, 0), 'deck_dark': ((.30, .32, .35), .6, 0, 0),
    'hull': ((.80, .81, .82), .5, 0, 0), 'hull_dark': ((.17, .19, .22), .5, .3, 0), 'hull_mid': ((.42, .45, .49), .5, .2, 0),
    'hull_orange': ((.85, .30, .05), .45, 0, 0), 'hull_teal': ((.06, .42, .48), .45, 0, 0), 'hull_yellow': ((.90, .52, .04), .45, 0, 0),
    'glass': ((1, 1, 1), 1, 1, 0), 'grid': ((1, 1, 1), 1, 1, 0), 'band': ((1, 1, 1), 1, 1, 0),
    'paint_white': ((.86, .87, .88), .3, 0, 0), 'paint_orange': ((.90, .27, .03), .32, 0, 0), 'paint_teal': ((.03, .38, .46), .32, 0, 0),
    'paint_dark': ((.03, .035, .045), .45, .2, 0), 'paint_steel': ((.42, .44, .47), .35, .8, 0), 'paint_yellow': ((.95, .58, .03), .5, 0, 0),
    'paint_body': ((.8, .8, .8), .28, .25, 0), 'paint_window': ((.015, .025, .035), .06, .6, 0), 'paint_line': ((.93, .93, .9), .7, 0, 0),
    'paint_gold': ((.42, .17, .03), .1, .85, 0), 'cloth_teal': ((.025, .27, .34), .75, 0, 0), 'cloth_orange': ((.85, .20, .03), .7, 0, 0),
    'cloth_cargo': ((.115, .118, .085), .9, 0, 0), 'cloth_black': ((.022, .024, .028), .7, 0, 0), 'cloth_strap': ((.20, .10, .045), .75, 0, 0),
    'cloth_hair': ((.075, .028, .014), .5, 0, 0), 'cloth_skin': ((.62, .34, .23), .5, 0, 0),
    'leaf': ((.07, .19, .035), .85, 0, 0), 'leaf_light': ((.20, .33, .06), .85, 0, 0),
    'tier': ((.8, .8, .8), .4, 0, 0), 'padtop': ((.8, .8, .8), .6, 0, 0),
    'glow_cyan': ((.15, .85, 1), .5, 0, 6), 'glow_amber': ((1, .5, .08), .5, 0, 6), 'glow_magenta': ((1, .08, .75), .5, 0, 7),
    'glow_teal': ((.05, 1, .75), .5, 0, 5), 'glow_white': ((1, .95, .85), .5, 0, 7), 'glow_red': ((1, .06, .03), .5, 0, 5), 'glow_thrust': ((.25, .65, 1), .5, 0, 9),
}
for name, (rgb, rough, metal, emit) in MATS.items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    if emit:
        b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (*rgb, 1), emit
MAT_INDEX = {n: i for i, n in enumerate(MATS)}
FACADES = ('glass', 'grid', 'band')


class Mesh:
    """One exported object. Every primitive appends to a single bmesh through the current transform `at`."""

    def __init__(self):
        self.bm = bmesh.new()
        self.done = self.bm.faces.layers.int.new('uvdone')
        self.uv = self.bm.loops.layers.uv.new('uv')
        self.at = Matrix()

    def _place(self, verts, mat, bevel, segs, recalc=False):
        faces = list({f for v in verts for f in v.link_faces})
        for f in faces:
            f.material_index = MAT_INDEX[mat]
        if recalc:
            bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        if bevel:
            edges = [e for e in {e for v in verts for e in v.link_edges} if len(e.link_faces) == 2 and e.calc_face_angle() > .45]
            r = bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=segs, affect='EDGES', clamp_overlap=True, material=-1)
            verts = list({v for f in r['faces'] for v in f.verts} | {v for v in verts if v.is_valid})
        return verts

    def box(self, x, y, z, w, d, h, mat='hull', bevel=.04, rot=0, segs=1, tilt=(0, 0)):
        """Centred on x, y; z is the bottom."""
        m = self.at @ Matrix.Translation((x, y, z + h / 2)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Diagonal((w, d, h, 1))
        return self._place(bmesh.ops.create_cube(self.bm, size=1, matrix=m)['verts'], mat, bevel, segs)

    def cyl(self, a, b, r, mat='hull', n=16, r2=None, bevel=0):
        a, b = Vector(a), Vector(b)
        d = b - a
        m = self.at @ Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        return self._place(bmesh.ops.create_cone(self.bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length, matrix=m)['verts'], mat, bevel, 1)

    def ball(self, c, r, mat, n=16, half=None):
        """r is a radius or an (x, y, z) triple; half keeps only vertices passing the test."""
        r = r if hasattr(r, '__len__') else (r, r, r)
        vs = bmesh.ops.create_uvsphere(self.bm, u_segments=n, v_segments=max(6, n * 2 // 3), radius=1)['verts']
        if half:
            drop = [v for v in vs if not half(v.co)]
            vs = [v for v in vs if half(v.co)]
            bmesh.ops.delete(self.bm, geom=drop, context='VERTS')
        m = self.at @ Matrix.Translation(c) @ Matrix.Diagonal((*r, 1))
        for v in vs:
            v.co = m @ v.co
        return self._place(vs, mat, 0, 1)

    def loft(self, rings, mat, caps=True, bevel=0, segs=1):
        """rings: lists of points with equal counts."""
        vs = [[self.bm.verts.new(self.at @ Vector(p)) for p in ring] for ring in rings]
        n = len(rings[0])
        for a, b in zip(vs, vs[1:]):
            for i in range(n):
                self.bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        if caps:
            self.bm.faces.new(vs[0][::-1])
            self.bm.faces.new(vs[-1])
        return self._place([v for ring in vs for v in ring], mat, bevel, segs, True)

    def limb(self, rings, mat, n=16, p=2.3):
        """Vertical loft of superellipses: (z, cx, cy, rx, ry)."""
        def pt(t, r):
            c, s = cos(t), sin(t)
            return (r[1] + math.copysign(abs(c) ** (2 / p), c) * r[3], r[2] + math.copysign(abs(s) ** (2 / p), s) * r[4], r[0])
        return self.loft([[pt(2 * pi * i / n, r) for i in range(n)] for r in rings], mat)

    def prism(self, poly, z0, z1, mat, bevel=0, segs=1):
        return self.loft([[(x, y, z) for x, y in poly] for z in (z0, z1)], mat, bevel=bevel, segs=segs)

    def side(self, poly, half, mat, bevel=0, segs=1):
        """Side silhouette of (y, z) points; half(z) is the half width at that height."""
        return self.loft([[(s * half(z), y, z) for y, z in poly] for s in (-1, 1)], mat, bevel=bevel, segs=segs)

    def panel(self, poly, half, mat, t=.012):
        """The same silhouette laid on both flanks as a thin plate."""
        for s in (-1, 1):
            self.loft([[(s * (half(z) + k), y, z) for y, z in poly] for k in (-.03, t)], mat)

    def lathe(self, prof, mat, n=96, a0=0, a1=2 * pi, c=T, flat=False):
        """Revolves (r, z) points about a vertical axis; wraps UVs round the axis so the cladding follows the curve."""
        full = abs(a1 - a0 - 2 * pi) < 1e-6
        steps = max(1, round(n * (a1 - a0) / (2 * pi)))
        size = 24 if mat in FACADES else 4
        cols = [[self.bm.verts.new(self.at @ (Vector((cos(t) * r, sin(t) * r, z)) + c)) for r, z in prof] for t in (a0 + (a1 - a0) * i / steps for i in range(steps + (not full)))]
        rmax = max(r for r, z in prof)
        around = max(1, round(2 * pi * rmax / size)) / (2 * pi)
        run = [0]
        for (r, z), (r2, z2) in zip(prof, prof[1:]):
            run.append(run[-1] + math.hypot(r2 - r, z2 - z) / size)
        faces = []
        for i in range(steps):
            A, B = cols[i], cols[(i + 1) % len(cols)]
            for j in range(len(prof) - 1):
                f = self.bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
                f.material_index = MAT_INDEX[mat]
                if not flat:
                    f[self.done] = 1
                    for l, (k, jj) in zip(f.loops, ((0, j), (1, j), (1, j + 1), (0, j + 1))):
                        l[self.uv].uv = ((a0 + (a1 - a0) * (i + k) / steps) * around, run[jj])
                faces.append(f)
        return faces

    def text(self, body, x, y, z, size, mat, rot=0, face=None):
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body, cu.size, cu.align_x, cu.align_y, cu.resolution_u = body, size, 'CENTER', 'CENTER', 2
        o = bpy.data.objects.new('t', cu)
        me = o.to_mesh()
        m = self.at @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z') @ (face or Matrix())
        vs = [self.bm.verts.new(m @ v.co) for v in me.vertices]
        for p in me.polygons:
            f = self.bm.faces.new([vs[i] for i in p.vertices])
            f.material_index = MAT_INDEX[mat]
        bpy.data.objects.remove(o)

    def rail(self, pts, h=1.1, gap=1.8):
        pts = [Vector(p) for p in pts]
        for a, b in zip(pts, pts[1:]):
            for z, r in ((h, .045), (h * .55, .025)):
                self.cyl(a + Vector((0, 0, z)), b + Vector((0, 0, z)), r, 'hull_yellow' if z == h else 'paint_steel', 6)
            k = max(1, round((b - a).length / gap))
            for i in range(k + 1):
                p = a.lerp(b, i / k)
                self.cyl(p, p + Vector((0, 0, h)), .035, 'paint_steel', 6)

    def finish(self, name, origin=(0, 0, 0), parent=None):
        for f in self.bm.faces:
            f.smooth = True
            if not f[self.done]:
                n = f.normal
                ax = max(range(3), key=lambda i: abs(n[i]))
                size = 24 if list(MATS)[f.material_index] in FACADES else 4
                for l in f.loops:
                    c = l.vert.co
                    u = (c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y)
                    l[self.uv].uv = (u[0] / size, u[1] / size)
        self.bm.faces.layers.int.remove(self.done)
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in MATS:
            me.materials.append(bpy.data.materials[m])
        me.set_sharp_from_angle(angle=rad(50))
        o = bpy.data.objects.new(name, me)
        scene.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.material_slot_remove_unused()
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier='w')
        o.select_set(False)
        if parent:
            o.parent = parent
        o.location = origin
        print(f'{name}: {len(me.polygons)} faces', flush=True)
        return o


def octagon(r, x=0, y=0):
    return [(x + r * cos(pi / 8 + i * pi / 4), y + r * sin(pi / 8 + i * pi / 4)) for i in range(8)]


def bush(m, x, y, z, r):
    vs = m.ball((x, y, z), (r, r, r * .85), random.choice(('leaf', 'leaf', 'leaf_light')), 9)
    for v in vs:
        v.co += Vector([random.uniform(-.16, .16) * r for _ in range(3)])


def planter(m, x, y, z, rot=0):
    m.box(x, y, z, 2.2, .9, .7, 'hull', .06, rot)
    m.box(x, y, z + .12, 2.24, .94, .1, 'hull_teal', 0, rot)
    for k in (-.75, -.25, .3, .8):
        bush(m, x + cos(rot) * k, y + sin(rot) * k, z + .85 + random.uniform(0, .25), random.uniform(.38, .58))


def cargo(m, x, y, z, rot=0):
    """A random piece of depot clutter."""
    if random.random() < .2:
        return planter(m, x, y, z, rot)
    k = random.random()
    c = random.choice(('hull_orange', 'hull_teal', 'hull', 'hull_mid', 'hull_yellow'))
    if k < .55:
        s = random.uniform(.8, 1.3)
        m.box(x, y, z, s * 1.2, s, s, c, .05, rot)
        m.box(x, y, z + s * .4, s * 1.23, s * 1.03, .1, 'hull_dark', .01, rot)
        if random.random() < .5:
            m.box(x + .05, y, z + s, s * .8, s * .8, s * .7, random.choice(('hull', 'hull_orange', 'hull_mid')), .04, rot + .2)
    elif k < .8:
        for dx, dy in ((0, 0), (.62, .1), (.25, .6)):
            m.cyl((x + dx, y + dy, z), (x + dx, y + dy, z + .95), .29, c, 14, bevel=.03)
            m.cyl((x + dx, y + dy, z + .3), (x + dx, y + dy, z + .62), .3, 'hull_dark', 14)
    else:
        m.box(x, y, z, 1.6, .9, 1.7, 'hull_mid', .06, rot)
        m.box(x, y, z + 1.7, 1.2, .6, .25, 'hull_dark', .04, rot)
        m.box(x, y, z + .9, 1.63, .5, .12, 'glow_cyan', 0, rot)


# ---------------------------------------------------------------- depot
def hub():
    m, d = Mesh(), Mesh()  # m gets the lightmap, d holds thin detail that doesn't need one
    polar = lambda r, a, z=0: (cos(a) * r, T.y + sin(a) * r, z)
    # main deck
    m.lathe([(14, 0), (30, 0)][::-1], 'deck', flat=True)
    m.lathe([(30, -1.1), (30.3, -1), (30.3, -.1), (30, 0)], 'hull')
    m.lathe([(11, -26), (12.5, -15), (17, -7), (24, -3.2), (29.2, -2), (30, -1.1)], 'hull_dark')
    m.lathe([(30.31, -.72), (30.31, -.5)], 'glow_cyan')
    d.lathe([(11, -230), (11, -26)], 'glass')
    for i in range(28):
        a = 2 * pi * i / 28
        m.at = Matrix.Translation(T) @ Matrix.Rotation(a, 4, 'Z')
        m.loft([[(r, s * .28, z) for r, z in ((11, -30), (13.4, -15.5), (19, -7), (29.4, -2.4), (29.4, -1.2), (18, -3), (11, -12))] for s in (-1, 1)], 'hull_mid', bevel=.05)
        m.box(22, 0, -4.4, 5, .2, .18, 'glow_cyan' if i % 4 == 0 else 'hull_dark', 0, tilt=(0, rad(-14)))
    m.at = Matrix()
    for i in range(12):
        a = 2 * pi * i / 12 + .1
        d.at = Matrix.Translation(T) @ Matrix.Rotation(a, 4, 'Z')
        d.box(11.6, 0, -230, 1.8, 1.4, 206, 'hull', .1)
    d.at = Matrix()

    # drum with three lit cargo bays facing the spine
    bays = [(rad(-90 + k * 40), c) for k, c in ((-1, 'amber'), (0, 'magenta'), (1, 'teal'))]
    half = rad(15)
    edges = [bays[2][0] + half, bays[0][0] - half + 2 * pi]
    walls = [(edges[0], edges[1])] + [(bays[i][0] + half, bays[i + 1][0] - half) for i in range(2)]
    for a0, a1 in walls:
        m.lathe([(15, 0), (15, .5), (14.8, .6), (14.8, 6)], 'hull', a0=a0, a1=a1)
        m.lathe([(14.83, 3.7), (14.83, 3.95)], 'glow_cyan', a0=a0 + .03, a1=a1 - .03)
    m.lathe([(14.8, 5.6), (15.6, 6.0), (15.6, 7.4), (18.5, 8), (19.4, 8.1), (19.4, 9), (18.8, 9)], 'hull')
    m.lathe([(15.62, 6.4), (15.62, 6.6)], 'glow_cyan')
    m.lathe([(18.8, 9), (12, 9)], 'deck_dark', flat=True)
    for a, c in bays:
        m.at = Matrix.Translation(T) @ Matrix.Rotation(a + pi / 2, 4, 'Z')  # local -y points out of the bay
        w = 14.8 * sin(half)
        z1 = 5.6
        for quad, mt in ((((-w, -14.4, .02), (w, -14.4, .02), (w, -7, .02), (-w, -7, .02)), 'deck_dark'), (((-w, -7, 0), (w, -7, 0), (w, -7, z1), (-w, -7, z1)), 'hull_mid'),
                         (((-w, -14.4, 0), (-w, -7, 0), (-w, -7, z1), (-w, -14.4, z1)), 'hull_dark'), (((w, -7, 0), (w, -14.4, 0), (w, -14.4, z1), (w, -7, z1)), 'hull_dark'),
                         (((-w, -7, z1), (w, -7, z1), (w, -14.4, z1), (-w, -14.4, z1)), 'hull_dark')):
            f = m.bm.faces.new([m.bm.verts.new(m.at @ Vector(p)) for p in quad])
            f.material_index = MAT_INDEX[mt]
        for s in (-1, 1):
            m.box(s * (w + .15), -14.6, 0, .7, 1.3, 6, 'hull_dark', .1)
            m.box(s * (w - .22), -15.27, .4, .16, .05, 4.9, f'glow_{c}', 0)
            m.box(s * (w - .5), -10.8, .03, .14, 6, .05, f'glow_{c}', 0)
        m.box(0, -14.7, 5.3, 2 * w + 1, 1.3, .9, 'hull_dark', .1)
        m.box(0, -15.38, 5.65, 2 * w - .6, .05, .22, f'glow_{c}', 0)
        for k in (-1, 0, 1):
            m.box(k * 2.2, -7.05, 1, 1.2, .06, 3, f'glow_{c}', 0)
        for k in range(3):
            cargo(m, -2.4 + k * 2.3, -8.4, .02)
        # floor chevrons lead out of the bay
        for k in range(3):
            y = -16.6 - k * .9
            for s in (-1, 1):
                m.loft([[(s * 0, y - .5, z), (s * 1.3, y, z), (s * 1.3, y + .3, z), (0, y - .2, z)] for z in (.0, .012)], 'paint_yellow')
        m.at = Matrix()

    # upper tower: waist, flared landing ring, glazed shaft with buttress fins
    m.lathe([(12, 9), (12, 13), (12.6, 15), (15, 17.6), (19.5, 19.6), (25, 20.4), (25.6, 20.7), (25.6, 21.7), (25, 21.8)], 'hull')
    m.lathe([(25.62, 21.05), (25.62, 21.3)], 'glow_cyan')
    m.lathe([(25, 21.8), (12, 21.8)], 'deck', flat=True)
    m.lathe([(12.04, 10.5), (12.04, 12.4)], 'glass')
    m.lathe([(13, 21.8), (13, 26), (12.3, 27)], 'hull')
    d.lathe([(12.2, 27), (11, 60), (10, 96)], 'glass')
    d.lathe([(10, 96), (13, 100), (15, 101), (15, 103), (9, 104), (8, 118), (5, 121), (4.6, 150), (.6, 156), (.3, 190)], 'hull')
    d.lathe([(15.02, 101.8), (15.02, 102.2)], 'glow_cyan')
    for z in (44, 62, 80):
        r = 12.2 - (z - 27) * .032 + .7
        d.lathe([(r - .9, z), (r, z + .2), (r, z + 1.2), (r - .9, z + 1.4)], 'hull')
    for i in range(12):
        a = 2 * pi * (i + .5) / 12
        m.at = Matrix.Translation(T) @ Matrix.Rotation(a, 4, 'Z')
        m.loft([[(r, s * .55, z) for r, z in ((12, 9), (13.6, 9), (13.6, 13.5), (15.6, 16.6), (20, 19), (24.4, 20.3), (19, 20), (12, 16))] for s in (-1, 1)], 'hull_mid', bevel=.08)
        d.at = m.at
        d.loft([[(r, s * .5, z) for r, z in ((11.5, 21.8), (17.5, 21.8), (15.4, 27), (13.6, 40), (11.6, 97), (9.6, 97))] for s in (-1, 1)], 'hull', bevel=.12)
        d.loft([[(r, s * .09, z) for r, z in ((15.3, 27.6), (15.48, 27.6), (13.72, 40), (12.5, 70), (12.3, 70), (13.5, 40))] for s in (-1, 1)], 'glow_cyan')
        if i % 2:
            m.box(13.75, 0, 9.4, .08, .22, 3.6, 'glow_cyan', 0)
    m.at = d.at = Matrix()

    # spine, its girders and the catwalks
    w, y0, y1 = SPINE
    m.box(0, (y0 + y1) / 2, -.59, 2 * w, y1 - y0, .6, 'deck', .01)
    m.box(0, (y0 + y1) / 2, -.62, 2 * w + .3, y1 - y0 + .3, .4, 'hull', .05)
    for x in (-2.8, 2.8):
        m.loft([[(x + s * .35, y, z) for y, z in ((29, -.6), (y0, -.6), (y0, -1.6), (4, -6), (22, -13), (29, -20))] for s in (-1, 1)], 'hull_mid', bevel=.06)
        for k in range(5):
            m.box(x * 1.14, y0 + 5 + k * 7, -1.5, .12, 4.4, .16, 'glow_cyan' if k % 2 else 'hull_dark', 0)
    for y in range(int(y0) + 3, 12, 4):
        m.box(0, y, -1.5, 2 * w, .4, .9, 'hull_dark', .04)
    for x in (-w + .35, w - .35):
        m.box(x, (y0 + y1) / 2, .005, .1, y1 - y0 - .4, .02, 'paint_yellow', 0)
    for k in range(7):
        m.box(0, y0 + 3 + k * 4.6, .005, .16, 2, .02, 'paint_line', 0)
    m.text('09', 0, 3.6, .026, 4.2, 'paint_line')
    m.text('NEO-STRATA', 0, 7, .026, 1.0, 'paint_line')

    def catwalk(p, q):
        p, q = Vector(p), Vector(q)
        a = math.atan2(q.y - p.y, q.x - p.x)
        L = (q - p).length
        m.at = Matrix.Translation(p) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(-math.asin((q.z - p.z) / L), 4, 'Y')
        m.box(L / 2, 0, -.3, L + .3, 3.2, .3, 'deck_dark', .03)
        for s in (-1, 1):
            m.box(L / 2, s * 1.55, -.7, L, .22, .72, 'hull_orange', .03)
            m.box(L / 2, s * 1.67, -.45, L * .8, .03, .12, 'glow_cyan', 0)
        d.at = m.at.copy()
        for s in (-1, 1):
            d.rail([(.1, s * 1.55, 0), (L - .1, s * 1.55, 0)])
        m.at = d.at = Matrix()
        return a

    for n, (x, y, z) in SOCKETS.items():
        c = Vector((x, y, z))
        if n in 'ABCD':
            s = 1 if x > 0 else -1
            catwalk((s * w, y, 0), (x - s * 7, y, z))
            foot = Vector((s * 2.8, y, -5))
        elif n == 'E':
            catwalk((0, y0, 0), (0, y + 7, z))
            foot = Vector((0, y0 + 3, -4))
        else:
            u = (c - T)
            u.z = 0
            u.normalize()
            p, q = T + u * 29.8, c - u * 7
            p.z = 0
            catwalk(p, q)
            foot = T + u * 20 + Vector((0, 0, -9))
        # cantilever arm and cradle under the pad
        tip = c + Vector((0, 0, -1.6))
        d1 = (tip - foot).normalized()
        side = Vector((-d1.y, d1.x, 0)).normalized()
        for s in (-1, 1):
            m.cyl(foot + side * s * 1.6, tip + side * s * 2.6, .55, 'hull_mid', 8, .3)
        m.cyl(c + Vector((0, 0, -2.6)), c + Vector((0, 0, -.9)), 2.2, 'hull_dark', 16, 3.6)
        m.cyl(c + Vector((0, 0, -3)), c + Vector((0, 0, -2.6)), 1.2, 'glow_cyan', 16)

    # crane portals over the spine, set just outside the walkway
    for y in (9.5, -10):
        for s in (-1, 1):
            m.loft([[(s * (6.1 + k), y + j, z) for k, j in ((-.5, -.6), (.5, -.6), (.5, .6), (-.5, .6))] for z in (-3, 9)] , 'hull_mid', bevel=.08)
            m.loft([[(s * x + k, y + j, z) for k, j in ((-.45, -.55), (.45, -.55), (.45, .55), (-.45, .55))] for x, z in ((6.1, 9), (4.4, 15.6))], 'hull_mid', bevel=.05)
            m.box(s * 5.2, y, -3, 2.2, 1.4, 1.6, 'hull_dark', .08)
            m.box(s * 6.1, y - .63, 1, .14, .06, 6, 'glow_amber', 0)
            m.box(s * 6.1, y, 6.8, 1.3, 1.5, .5, 'hull_orange', .05)
        m.box(0, y, 15.4, 10.2, 1.3, 1, 'hull_orange', .1)
        m.box(0, y - .7, 15.7, 5, .06, .3, 'glow_amber', 0)

    # deck paint: a dark service road with coloured lanes running to it from the bays
    m.lathe([(26.4, .008), (18.8, .008)], 'deck_dark', flat=True)
    for k, (a, c) in enumerate(((-130, 'hull_orange'), (-90, 'hull_yellow'), (-50, 'hull_teal'))):
        for q in (-1, 1):
            m.lathe([(18.7, .013), (15.3, .013)], c, a0=rad(a) + q * .17 - .012, a1=rad(a) + q * .17 + .012, flat=True)
        m.lathe([(29.2 - k * .0, .013), (28.9, .013)], 'hull_orange', a0=rad(-80) + k * 2, a1=rad(-80) + k * 2 + 1.6, flat=True)
    for r in (18.6, 26.6):
        for i in range(48):
            a = 2 * pi * i / 48
            for f in m.lathe([(r + .12, .014), (r - .12, .014)], 'paint_yellow' if r > 20 else 'paint_line', a0=a, a1=a + .075, flat=True):
                pass
    for i in range(12):
        a = 2 * pi * i / 12 + .26
        m.text(f'{i + 1:02}', *polar(22.6, a, .016), 1.8, 'paint_line', a + pi / 2)

    # conveyor bridge from the annex, ending on the deck
    m.box(42, 24, .1, 52, 1.9, .75, 'hull_mid', .05)
    m.box(42.5, 24, .85, 51, 1.5, .1, 'paint_dark', 0)
    for s in (-1, 1):
        m.box(42, 24 + s * .92, .8, 52, .16, .42, 'hull_orange', .03)
        m.box(42, 24 + s * 1.02, .45, 51, .03, .1, 'glow_amber', 0)
    for x in range(18, 26, 3):
        m.box(x, 24, 0, .3, 1.7, .3, 'hull_dark', .02)
    for k in range(8):
        d.cyl((29 + k * 3.2, 24.8, .1), (32.2 + k * 3.2, 24.8, -2.4), .1, 'hull_orange', 6)
        d.cyl((29 + k * 3.2, 23.2, -2.4), (32.2 + k * 3.2, 23.2, .1), .1, 'hull_orange', 6)
    for s in (23.2, 24.8):
        d.cyl((27, s, -2.4), (56, s, -2.4), .14, 'hull_orange', 8)
    # scanner arch
    for s in (-1, 1):
        m.box(23, 24 + s * 1.5, 0, 1.1, .5, 3, 'hull', .08)
        m.box(22.4, 24 + s * 1.26, .9, .06, .06, 1.8, 'glow_cyan', 0)
    m.box(23, 24, 2.8, 1.2, 3.5, .7, 'hull', .1)
    m.box(22.38, 24, 3.05, .05, 2.4, .16, 'glow_cyan', 0)
    # consoles: crane and arm
    for x, y, r in ((-3.3, 8.2, 0), (11.2, 21.4, .6)):
        m.at = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(r, 4, 'Z')
        m.box(0, 0, 0, .9, .5, .95, 'hull_dark', .06)
        m.box(0, -.12, .93, 1.1, .7, .08, 'hull_orange', .03, tilt=(rad(22), 0))
        m.box(0, -.12, 1.0, .95, .55, .03, 'glow_cyan', 0, tilt=(rad(22), 0))
        m.at = Matrix()
    # mag-tube launcher beside the arm
    m.cyl((14.6, 16.2, 0), (14.6, 16.2, .7), 1.35, 'hull_dark', 24, bevel=.06)
    m.cyl((14.6, 16.2, .7), (14.6, 16.2, 1), 1.1, 'hull_orange', 24, bevel=.05)
    m.cyl((14.6, 16.2, 1), (14.6, 16.2, 1.05), .85, 'glow_cyan', 24)

    # clutter against the drum and along the rim, outside the walkable band
    for i in range(46):
        a = rad(-90) + 2 * pi * (i + .5) / 46
        if any(abs((a - b + pi) % (2 * pi) - pi) < half + .07 for b, _ in bays) or random.random() < .25:
            continue
        cargo(m, *polar(16.3, a), rot=a + pi / 2)
    for i in range(40):
        a = rad(-62) + rad(300) * i / 39
        x, y, _ = polar(28.5, a)
        if abs(y - 24) < 3.5 or (x < 0 and abs(y - 28) < 5.5) or abs(x) < 7 and y < 20 or random.random() < .35:
            continue
        cargo(m, x, y, 0, rot=a + pi / 2)
    for i in range(26):
        a = 2 * pi * i / 26
        cargo(m, *polar(random.uniform(15, 17.5), a, 9.02), rot=a)
        if i % 2:
            cargo(m, *polar(random.uniform(18.5, 23), a, 21.82), rot=a)
    # roof plant and masts
    for i in range(5):
        a = 2 * pi * i / 5 + .4
        x, y, _ = polar(10, a)
        d.cyl((x, y, 103), (x, y, 118 + i * 3), .22, 'paint_steel', 6, .06)
    for i in range(30):  # pipes on the drum
        a = 2 * pi * i / 30 + .05
        if all(abs((a - b + pi) % (2 * pi) - pi) > half + .06 for b, _ in bays):
            d.cyl(polar(15.1, a, 0), polar(15.1, a, 6), .1, random.choice(('paint_steel', 'hull_orange', 'hull_teal')), 8)

    # railings
    rim = [rad(-90) + 2 * pi * i / 80 for i in range(81)]
    for a, b in zip(rim, rim[1:]):
        x, y, _ = polar(29.7, (a + b) / 2)
        if abs(x) < 5.6 and y < 20 or x > 0 and abs(y - 24) < 1.8 or x < 0 and abs(y - 29) < 2.2:
            continue
        d.rail([polar(29.7, a), polar(29.7, b)])
        d.rail([polar(19.1, a, 9), polar(19.1, b, 9)])
        d.rail([polar(25.2, a, 21.8), polar(25.2, b, 21.8)])
    for s in (-1, 1):
        for a, b in ((y0 + .1, -20.7), (-17.3, -1.7), (1.7, 11)):
            d.rail([(s * (w - .06), a, 0), (s * (w - .06), b, 0)])
        d.rail([(s * 1.7, y0 + .1, 0), (s * (w - .06), y0 + .1, 0)])

    # annex across the conveyor, and the overlook used by the title shot
    d.box(69, 24, -230, 26, 34, 229, 'band', .2)
    m.box(69, 24, -1.2, 28, 36, 1.2, 'hull', .15)
    m.box(69, 24, 0, 27, 35, .06, 'deck', 0)
    for y in (14, 20):
        m.cyl((62, y - 3, 0), (62, y - 3, 6), 2, 'glass', 24)
        m.cyl((62, y - 3, 6), (62, y - 3, 7), 2.3, 'hull', 24, bevel=.1)
        m.cyl((62, y - 3, 1.5), (62, y - 3, 1.7), 2.06, 'glow_cyan', 24)
        m.cyl((62, y - 3, 4.5), (62, y - 3, 4.7), 2.06, 'glow_cyan', 24)
    m.box(74, 32, 0, 12, 14, 9, 'hull', .2)
    m.box(68, 32, 2, .1, 9, 3, 'glow_teal', 0)
    m.box(74, 32, 9, 9, 10, 1.4, 'hull_mid', .1)
    for i in range(16):
        cargo(m, random.uniform(58, 80), random.uniform(9, 22), .06, random.random())
    d.rail([(55.2, 6.4, 0), (82.8, 6.4, 0), (82.8, 41.6, 0), (55.2, 41.6, 0), (55.2, 26, 0)])
    d.rail([(55.2, 6.4, 0), (55.2, 22, 0)])
    m.box(-15, -47, 5.2, 7, 4, .5, 'deck_dark', .05)
    m.box(-15, -47, 4.9, 7.4, 4.4, .5, 'hull', .06)
    d.cyl((-15, -52, -40), (-15, -48, 5), 1.0, 'hull_mid', 10)
    d.rail([(-18.4, -45.1, 5.7), (-11.6, -45.1, 5.7), (-11.6, -48.9, 5.7)])
    d.rail([(-18.4, -45.1, 5.7), (-18.4, -48.9, 5.7)])
    return m.finish('hub'), d.finish('hub_detail')


def pad():
    m = Mesh()
    m.prism(octagon(7.6), -.55, 0, 'hull_mid', .08)
    m.prism(octagon(7.2), 0, .03, 'padtop')
    m.prism(octagon(7.75), -.42, -.2, 'tier')
    outer = octagon(9.0)
    inner = octagon(7.7)
    for i in range(8):  # sloped safety mesh round the rim, left open on the four sides a catwalk can meet
        if i % 2:
            continue
        a, b, c, e = inner[i], inner[(i + 1) % 8], outer[(i + 1) % 8], outer[i]
        for k in range(9):
            t = k / 8
            p, q = Vector((*a, -.25)).lerp(Vector((*b, -.25)), t), Vector((*e, .15)).lerp(Vector((*c, .15)), t)
            m.cyl(p, q, .035, 'paint_steel', 5)
        for t in (.35, .7, 1):
            m.cyl(Vector((*a, -.25)).lerp(Vector((*e, .15)), t), Vector((*b, -.25)).lerp(Vector((*c, .15)), t), .04, 'paint_steel', 5)
    for x, y in octagon(7.0):
        m.cyl((x, y, 0), (x, y, .16), .17, 'paint_dark', 10)
        m.cyl((x, y, .16), (x, y, .21), .12, 'tier', 10)
    m.finish('pad')


# ---------------------------------------------------------------- fleet
def van():
    m = Mesh()
    hw = lambda z: 1.08 - max(0, z - 1.35) * .13
    body = [(2.75, .5), (2.85, 1.2), (2.74, 2.3), (2.5, 2.5), (-1.1, 2.5), (-1.5, 2.36), (-2.3, 1.5), (-2.8, 1.25), (-2.92, .9), (-2.8, .45)]
    m.side(body, hw, 'paint_white', .1, 3)
    m.side([(2.6, .28), (2.72, .62), (-2.72, .62), (-2.55, .28)], lambda z: 1.0, 'paint_dark', .05)
    m.panel([(2.7, 1.06), (2.7, 1.32), (-2.55, 1.32), (-2.7, 1.06)], hw, 'paint_orange')
    m.panel([(2.66, .7), (2.7, .98), (-2.76, .98), (-2.74, .7)], hw, 'paint_teal')
    m.panel([(-.55, 1.5), (-.55, 2.2), (-1.35, 2.2), (-1.95, 1.5)], hw, 'paint_window')
    m.panel([(2.4, 1.55), (2.36, 2.15), (1.5, 2.15), (1.5, 1.55)], hw, 'paint_window')
    m.panel([(1.2, .72), (1.2, 2.28), (1.16, 2.28), (1.16, .72)], hw, 'paint_dark')
    m.panel([(-.42, .72), (-.42, 2.28), (-.46, 2.28), (-.46, .72)], hw, 'paint_dark')
    # windscreen lies on the slope between the roof edge and the bonnet
    m.loft([[(x, y - k * .72, z + k * .69) for x, y, z in ((-.92, -2.24, 1.55), (.92, -2.24, 1.55), (.82, -1.54, 2.29), (-.82, -1.54, 2.29))] for k in (-.02, .035)], 'paint_window')
    m.box(0, .75, 2.48, 1.5, 3.0, .14, 'paint_teal', .05)
    # tail: glazed doors, stripes carried round, step and jets
    for s in (-1, 1):
        m.box(s * .44, 2.79, 1.52, .72, .06, .62, 'paint_window', .02, tilt=(rad(5.5), 0))
        m.box(s * .1, 2.87, 1.0, .05, .05, .3, 'paint_steel', .01)
        m.cyl((s * .5, 2.7, .5), (s * .5, 2.98, .5), .17, 'paint_dark', 16, bevel=.02)
        m.cyl((s * .5, 2.98, .5), (s * .5, 2.99, .5), .12, 'glow_thrust', 16)
    m.box(0, 2.835, 1.06, 1.9, .06, .26, 'paint_orange', .01)
    m.box(0, 2.81, .7, 1.9, .06, .28, 'paint_teal', .01)
    m.box(0, 2.86, .74, .03, .04, 1.5, 'paint_dark', 0, tilt=(rad(2), 0))
    m.box(0, 2.72, 2.3, .9, .08, .07, 'glow_red', .01)
    m.box(0, 1.7, 2.6, .9, .7, .18, 'paint_dark', .04)
    m.box(-.5, -.3, 2.6, .3, .5, .12, 'paint_orange', .03)
    m.box(0, -2.84, .62, 1.5, .14, .24, 'paint_dark', .03)
    for s in (-1, 1):
        m.box(s * .78, -2.86, .93, .38, .08, .14, 'glow_white', .02)
        m.box(s * .9, 2.8, 1.0, .14, .08, .5, 'glow_red', .02)
        m.cyl((s * .8, 1.2, 2.58), (s * .8, -1.0, 2.58), .035, 'paint_steel', 6)
        m.box(s * 1.18, -1.75, 1.45, .2, .1, .24, 'paint_dark', .03)
        for y in (-1.75, 1.75):
            m.cyl((s * 1.0, y, .12), (s * 1.0, y, .72), .52, 'paint_dark', 20, bevel=.06)
            m.cyl((s * 1.0, y, .3), (s * 1.0, y, .5), .56, 'paint_orange', 20)
            m.cyl((s * 1.0, y, .06), (s * 1.0, y, .13), .4, 'glow_thrust', 20)
    m.finish('van')


def car():
    m = Mesh()
    hw = lambda z: 1.05 - abs(z - .62) * .28
    m.side([(2.3, .5), (2.42, .86), (2.1, 1.05), (.9, 1.1), (-.6, .96), (-2.05, .74), (-2.5, .56), (-2.4, .38), (2.15, .32)], hw, 'paint_body', .07, 3)
    m.side([(1.75, 1.02), (.75, 1.46), (-.2, 1.44), (-1.3, .86)], lambda z: .84 - (z - .9) * .42, 'paint_window', .05, 2)
    m.side([(.86, 1.40), (.72, 1.49), (-.18, 1.47), (-.28, 1.40)], lambda z: .42, 'paint_body', .02)
    m.panel([(2.2, .58), (2.25, .68), (-2.3, .6), (-2.3, .54)], hw, 'paint_dark')
    m.side([(-1.0, .90), (-1.9, .77), (-1.9, .80), (-1.0, .93)], lambda z: .5, 'paint_dark')
    m.box(0, -2.42, .5, 1.5, .1, .05, 'glow_white', 0)
    m.box(0, 2.38, .78, 1.7, .1, .09, 'glow_red', 0)
    for s in (-1, 1):
        m.loft([[(s * .86 + k, y, z) for y, z in ((1.25, 1.02), (2.35, 1.0), (2.65, 1.5), (2.25, 1.5))] for k in (-.035, .035)], 'paint_body', bevel=.015)
        m.box(s * .45, 2.4, .5, .42, .3, .2, 'paint_dark', .04)
        m.cyl((s * .45, 2.5, .6), (s * .45, 2.57, .6), .09, 'glow_thrust', 12)
        for y in (-1.45, 1.4):
            m.cyl((s * .8, y, .24), (s * .8, y, .6), .4, 'paint_dark', 18, bevel=.05)
            m.cyl((s * .8, y, .18), (s * .8, y, .25), .31, 'glow_thrust', 18)
    m.finish('car')


def drone():
    m = Mesh()
    m.loft([[(cos(t) * rx, y, .95 + z + sin(t) * rz) for t in (2 * pi * i / 14 for i in range(14))] for y, rx, rz, z in ((-1.75, .18, .12, -.05), (-1.5, .45, .26, 0), (-.7, .68, .4, .04), (.6, .66, .42, .04), (1.3, .42, .3, .04), (1.6, .2, .16, .02))], 'paint_white')
    m.box(0, .1, 1.34, .7, 1.4, .16, 'paint_orange', .06)
    m.ball((0, -1.55, .86), .2, 'paint_window', 12)
    m.box(0, .9, 1.45, .4, .4, .12, 'glow_cyan', .02)
    for sx in (-1, 1):
        m.box(sx * .55, -.2, .32, .12, 1.7, .5, 'paint_dark', .03)
        m.box(sx * .62, -.2, .2, .3, 1.9, .14, 'paint_yellow', .03)
        for sy in (-1, 1):
            c = Vector((sx * 2.05, sy * 1.75, 1.15))
            m.cyl((sx * .5, sy * .8, 1.05), c, .13, 'paint_steel', 8)
            m.lathe([(1.0, -.17), (1.12, -.12), (1.12, .14), (1.04, .2), (.96, .14), (.96, -.12), (1.0, -.17)], 'paint_dark', 28, c=c)
            m.lathe([(1.125, -.03), (1.125, .05)], 'glow_cyan', 28, c=c)
            m.cyl(c + Vector((0, 0, -.16)), c + Vector((0, 0, .12)), .15, 'paint_steel', 10)
            for k in range(3):
                a = k * 2 * pi / 3
                m.cyl(c + Vector((0, 0, -.1)), c + Vector((cos(a) * .98, sin(a) * .98, -.1)), .03, 'paint_steel', 5)
    m.finish('drone')
    f = Mesh()
    for k in range(5):
        a = k * 2 * pi / 5
        f.at = Matrix.Rotation(a, 4, 'Z')
        f.box(.5, 0, -.012, .85, .16, .024, 'paint_dark', 0, tilt=(rad(16), 0))
    f.finish('drone_fan')


def crates():
    m = Mesh()
    m.box(0, 0, .06, .92, .92, .88, 'hull_mid', .03)
    for a in (-1, 1):
        for b in (-1, 1):
            m.box(a * .44, b * .44, 0, .14, .14, 1.0, 'hull_dark', .02)
            m.box(0, a * .44, .43 + b * .43, .9, .14, .14, 'hull_dark', .02)
            m.box(a * .44, 0, .43 + b * .43, .14, .9, .14, 'hull_dark', .02)
    for s in (-1, 1):
        m.box(s * .47, 0, .3, .03, .5, .4, 'tier', 0)
        m.box(0, s * .47, .3, .5, .03, .4, 'tier', 0)
    m.box(0, 0, .93, .5, .5, .03, 'tier', 0)
    m.finish('crate')
    m = Mesh()
    m.box(0, 0, .1, 2.5, 1.7, 1.6, 'hull_mid', .05)
    for x in (-1.25, 1.25):
        for y in (-.85, .85):
            m.box(x, y, 0, .22, .22, 1.8, 'hull_dark', .04)
        m.box(x, 0, 1.6, .2, 1.7, .2, 'hull_dark', .03)
        m.box(x, 0, 0, .2, 1.7, .2, 'hull_dark', .03)
    for y in (-.85, .85):
        for z in (0, 1.6):
            m.box(0, y, z, 2.5, .2, .2, 'hull_dark', .03)
        for k in range(-3, 4):
            m.box(k * .3, y * 1.01, .25, .12, .06, 1.3, 'hull', .01)
        m.box(0, y * 1.06, .75, 2.2, .04, .32, 'tier', 0)
    for x in (-1.27, 1.27):
        m.box(x, 0, .5, .05, 1.0, .8, 'tier', 0)
    m.box(0, 0, 1.7, 1.3, .8, .05, 'tier', 0)
    m.finish('container')


def arm():
    """Joint origins: base turntable, shoulder, elbow, wrist."""
    m = Mesh()
    m.cyl((0, 0, 0), (0, 0, .35), 1.1, 'hull_dark', 24, bevel=.05)
    m.cyl((0, 0, .35), (0, 0, .9), .8, 'paint_yellow', 24, bevel=.05)
    for s in (-1, 1):
        m.box(s * .42, 0, .8, .22, .8, 1.0, 'paint_yellow', .08)
    base = m.finish('arm_base')
    m = Mesh()
    m.cyl((-.5, 0, 0), (.5, 0, 0), .42, 'paint_dark', 18, bevel=.04)
    m.loft([[(x, y, z) for x, y in ((-w, -d), (w, -d), (w, d), (-w, d))] for z, w, d in ((-.1, .26, .4), (.6, .26, .34), (2.5, .2, .24), (2.9, .2, .24))], 'paint_yellow', bevel=.05)
    m.cyl((.3, .1, .3), (.3, .05, 2.2), .07, 'paint_steel', 8)
    low = m.finish('arm_lower', (0, 0, 1.5), base)
    m = Mesh()
    m.cyl((-.34, 0, 0), (.34, 0, 0), .32, 'paint_dark', 18, bevel=.04)
    m.loft([[(x, y, z) for x, y in ((-w, -d), (w, -d), (w, d), (-w, d))] for z, w, d in ((-.2, .22, .26), (.5, .2, .24), (2.3, .13, .15))], 'paint_yellow', bevel=.04)
    m.box(0, -.2, 1.2, .1, .06, .7, 'glow_amber', 0)
    up = m.finish('arm_upper', (0, 0, 2.8), low)
    m = Mesh()
    m.cyl((0, 0, -.1), (0, 0, .35), .2, 'paint_dark', 14, bevel=.03)
    for k in range(4):
        m.at = Matrix.Rotation(k * pi / 2 + pi / 4, 4, 'Z')
        m.box(.32, 0, .28, .5, .14, .1, 'paint_steel', .02)
        m.box(.56, 0, .3, .1, .14, .55, 'paint_steel', .02)
    m.finish('arm_claw', (0, 0, 2.35), up)


# ---------------------------------------------------------------- courier
def courier():
    m = Mesh()  # pelvis, origin at hip height
    m.limb([(-.12, 0, .01, .125, .10), (-.05, 0, .012, .168, .122), (.02, 0, .008, .166, .118), (.10, 0, 0, .142, .10)], 'cloth_cargo', 20)
    m.limb([(.055, 0, 0, .156, .113), (.105, 0, 0, .152, .108)], 'cloth_strap', 20)
    m.box(0, -.112, .052, .07, .03, .055, 'paint_steel', .008)
    for x, y, r in ((-.155, .02, pi / 2), (.155, .03, pi / 2), (-.08, .115, 0), (.075, .115, 0)):
        m.box(x, y, -.005, .08, .045, .085, 'cloth_strap', .012, r)
    root = m.finish('hero_pelvis')

    m = Mesh()  # torso, origin at the waist
    m.limb([(-.04, 0, 0, .142, .10), (.03, 0, 0, .134, .095), (.12, 0, -.004, .146, .106), (.24, 0, -.01, .172, .122), (.34, 0, -.004, .184, .116), (.405, 0, .004, .150, .092), (.44, 0, .008, .075, .068)], 'cloth_teal', 24)
    m.limb([(-.03, 0, 0, .146, .104), (.035, 0, 0, .141, .101)], 'cloth_black', 24)
    m.limb([(.40, 0, .006, .098, .086), (.455, 0, .006, .086, .08), (.485, 0, .01, .092, .086)], 'cloth_orange', 20)
    m.loft([[(x, -.112 - k, z) for x, z in ((-.12, .2), (.12, .2), (.14, .3), (.10, .37), (-.10, .37), (-.14, .3))] for k in (-.02, .028)], 'paint_white', bevel=.012)
    m.box(0, -.142, .25, .09, .02, .035, 'glow_cyan', .004)
    for s in (-1, 1):  # harness
        m.loft([[(s * x + k, y, z) for x, y, z in ((.085, -.13, .20), (.09, -.115, .36), (.095, 0, .425), (.09, .11, .36), (.085, .125, .16), (.085, .10, .16), (.09, .085, .34), (.095, 0, .405), (.09, -.09, .34), (.085, -.10, .20))] for k in (-.018, .018)], 'cloth_strap')
        m.box(s * .135, -.02, .08, .02, .13, .10, 'cloth_orange', .008)
    # backpack: shell, armour plates, power cores, tanks
    m.box(0, .165, .09, .25, .11, .30, 'paint_teal', .035, segs=3)
    m.box(0, .215, .12, .17, .05, .22, 'paint_white', .02, segs=2)
    m.box(0, .238, .165, .10, .02, .12, 'paint_dark', .012)
    m.box(0, .249, .185, .055, .01, .08, 'glow_amber', .004)
    for s in (-1, 1):
        m.box(s * .085, .228, .305, .05, .03, .05, 'paint_orange', .01)
        m.box(s * .062, .243, .13, .014, .012, .19, 'glow_cyan', 0)
        m.cyl((s * .145, .165, .10), (s * .145, .165, .32), .036, 'paint_orange', 14, bevel=.01)
        m.cyl((s * .145, .165, .32), (s * .145, .165, .35), .022, 'paint_steel', 10)
        m.cyl((s * .145, .165, .19), (s * .145, .165, .215), .0375, 'glow_cyan', 14)
    m.box(0, .17, .385, .16, .06, .025, 'paint_dark', .008)
    torso = m.finish('hero_torso', (0, 0, .10), root)

    m = Mesh()  # head, origin at the neck
    m.limb([(-.05, 0, .01, .05, .052), (.05, 0, .005, .048, .052)], 'cloth_black', 14)
    m.limb([(.03, 0, -.03, .035, .035), (.06, 0, -.028, .062, .07), (.12, 0, -.022, .074, .088), (.19, 0, -.02, .078, .092)], 'cloth_skin', 18, 2.1)
    m.ball((0, .012, .165), (.122, .140, .132), 'paint_teal', 28, lambda c: c.z > -.55 and (c.y > -.45 or c.z > .35))
    m.ball((0, .012, .165), (.1235, .1415, .1335), 'paint_white', 28, lambda c: abs(c.x) < .24 and c.z > .1 and c.y > -.75)
    m.ball((0, .012, .165), (.125, .143, .135), 'paint_orange', 28, lambda c: abs(c.x) < .1 and c.z > .1 and c.y > -.75)
    m.ball((0, -.012, .152), (.117, .146, .130), 'paint_gold', 32, lambda c: c.y < -.2 and -.93 < c.z < .60)
    for s in (-1, 1):
        m.cyl((s * .105, .02, .14), (s * .142, .02, .14), .048, 'paint_orange', 20, bevel=.008)
        m.cyl((s * .142, .02, .14), (s * .147, .02, .14), .030, 'glow_cyan', 20)
        m.box(s * .115, -.055, .10, .02, .08, .03, 'paint_dark', .006)
    m.cyl((.135, .05, .16), (.135, .075, .29), .005, 'paint_dark', 6)
    m.box(0, .135, .055, .06, .04, .04, 'cloth_black', .01)
    head = m.finish('hero_head', (0, .005, .455), torso)

    m = Mesh()  # ponytail, origin where it leaves the helmet
    tail = [(0, .0, .022), (.045, .045, .036), (.06, -.03, .042), (.055, -.12, .038), (.04, -.20, .026), (.03, -.265, .006)]
    m.loft([[(cos(t) * r * .9, y + sin(t) * r, z) for t in (2 * pi * i / 12 for i in range(12))] for y, z, r in tail], 'cloth_hair')
    m.finish('hero_tail', (0, .15, .075), head)

    for s, side in ((-1, 'r'), (1, 'l')):
        m = Mesh()
        m.ball((0, 0, 0), (.062, .064, .064), 'cloth_teal', 16)
        m.limb([(-.27, 0, 0, .043, .045), (-.12, 0, 0, .053, .056), (0, 0, 0, .056, .060)], 'cloth_teal', 16)
        m.ball((s * .014, 0, -.005), (.078, .084, .088), 'paint_orange', 20, lambda c: c.z > -.35 and s * c.x > -.35)
        m.box(s * .088, 0, -.022, .014, .05, .04, 'glow_cyan', .004)
        m.limb([(-.19, 0, 0, .054, .057), (-.155, 0, 0, .056, .059)], 'cloth_orange', 16)
        up = m.finish(f'hero_arm_{side}', (s * .205, .002, .365), torso)
        m = Mesh()
        m.ball((0, 0, 0), .047, 'cloth_black', 14)
        m.limb([(-.235, 0, 0, .031, .034), (-.08, 0, 0, .046, .048), (0, 0, 0, .044, .046)], 'cloth_teal', 16)
        m.limb([(-.215, 0, 0, .044, .048), (-.20, 0, 0, .050, .054), (-.085, 0, 0, .060, .063), (-.07, 0, 0, .054, .057)], 'paint_orange' if s < 0 else 'paint_teal', 16)
        m.box(s * .058, .0, -.19, .016, .062, .115, 'paint_dark', .006)
        m.box(s * .067, .0, -.18, .006, .048, .095, 'glow_cyan', 0)
        m.box(0, -.005, -.325, .036, .078, .095, 'cloth_black', .014, segs=2)
        m.box(-s * .012, -.012, -.375, .030, .066, .06, 'cloth_black', .013, segs=2, tilt=(0, -s * .45))
        m.cyl((0, -.04, -.26), (-s * .02, -.062, -.325), .012, 'cloth_black', 8)
        m.finish(f'hero_fore_{side}', (0, 0, -.27), up)

        m = Mesh()
        m.ball((0, 0, 0), (.088, .10, .09), 'cloth_cargo', 16)
        m.limb([(-.44, 0, 0, .060, .068), (-.30, 0, 0, .075, .083), (-.12, 0, .003, .092, .102), (0, 0, .004, .090, .104)], 'cloth_cargo', 18)
        m.box(s * .088, .005, -.29, .045, .12, .14, 'cloth_cargo', .014, segs=2)
        m.box(s * .10, .005, -.185, .03, .125, .035, 'cloth_strap', .008)
        m.limb([(-.155, 0, .003, .094, .104), (-.13, 0, .003, .095, .105)], 'cloth_black', 18)
        th = m.finish(f'hero_leg_{side}', (s * .092, 0, -.03), root)
        m = Mesh()
        m.ball((0, 0, 0), (.060, .066, .062), 'cloth_cargo', 14)
        m.limb([(-.24, 0, .01, .060, .066), (-.10, 0, .012, .066, .074), (0, 0, 0, .060, .068)], 'cloth_cargo', 16)
        m.loft([[(x, -.062 - k, z) for x, z in ((-.04, -.07), (.04, -.07), (.05, 0), (.035, .06), (-.035, .06), (-.05, 0))] for k in (-.01, .022)], 'paint_orange', bevel=.008)
        m.limb([(-.42, 0, .012, .050, .062), (-.36, 0, .010, .052, .060), (-.24, 0, .012, .064, .072), (-.19, 0, .012, .068, .076)], 'cloth_black', 16)
        for z in (-.24, -.31):
            m.limb([(z - .012, 0, .011, .066, .073), (z + .012, 0, .011, .067, .074)], 'cloth_strap', 16)
        sh = m.finish(f'hero_shin_{side}', (0, 0, -.44), th)
        m = Mesh()
        m.loft([[(x * w, y, z0 + (z + 1) * .5 * h) for x, z in ((-1, -1), (1, -1), (1, .3), (.6, 1), (-.6, 1), (-1, .3))] for y, w, z0, h in ((.075, .042, -.045, .10), (.03, .049, -.045, .13), (-.06, .052, -.045, .10), (-.14, .050, -.045, .068), (-.18, .036, -.04, .05))], 'cloth_black', bevel=.008)
        m.box(0, -.052, -.058, .096, .255, .02, 'paint_orange', .008)
        m.finish(f'hero_foot_{side}', (0, .01, -.415), sh)


# ---------------------------------------------------------------- city
def roof(m, w, d, z):
    m.box(0, 0, z, w + .6, d + .6, 1.2, 'hull_mid', .1)
    if random.random() < .8:  # roof garden
        gx, gy = w * random.choice((-.24, .24)), d * random.choice((-.2, .2))
        m.box(gx, gy, z + 1.2, w * .46, d * .5, .5, 'leaf_light', 0)
        for _ in range(12):
            bush(m, gx + random.uniform(-.2, .2) * w, gy + random.uniform(-.22, .22) * d, z + 2.4, random.uniform(1.2, 2.4))
    for _ in range(7):
        a, b = random.uniform(2, w * .3), random.uniform(2, d * .3)
        m.box(random.uniform(-.32, .32) * w, random.uniform(-.32, .32) * d, z + 1.2, a, b, random.uniform(1.5, 5), random.choice(('hull', 'hull_mid', 'hull_dark')), .1)


def garden(m, r, z):
    """A hedge of trees round a terrace."""
    for i in range(22):
        a = 2 * pi * i / 22
        k = 1 / max(abs(cos(a)), abs(sin(a)))
        bush(m, cos(a) * r * min(k, 1.15), sin(a) * r * min(k, 1.15), z + 1.2, random.uniform(1.3, 2.3))


def city():
    def b1(m):
        m.box(0, 0, 0, 36, 36, 96, 'grid', 0); m.box(0, 0, 96, 28, 28, 60, 'grid', 0); m.box(0, 0, 96, 37, 37, 1.5, 'hull_mid', .1); garden(m, 16.2, 97.5); roof(m, 28, 28, 156)
    def b2(m):
        for z0, z1, r in ((0, 168, 22), (168, 216, 18), (216, 240, 13)):
            m.prism(octagon(r), z0, z1, 'glass'); m.prism(octagon(r + .5), z1 - 1, z1 + .8, 'hull')
        for x, y in octagon(20.4):
            m.box(x, y, 0, 1.6, 1.6, 186, 'hull', .1)
        m.cyl((0, 0, 240), (0, 0, 256), .8, 'hull', 8, .2)
    def b3(m):
        m.box(0, 0, 0, 44, 30, 72, 'band', 0); roof(m, 44, 30, 72)
    def b4(m):
        m.lathe([(18, 0), (18, 144)], 'glass', 40, c=Vector()); m.lathe([(18, 144), (20, 146), (20, 149), (12, 149), (11, 158), (0, 160)], 'hull', 40, c=Vector())
        for z in (48, 96):
            m.lathe([(18, z), (19.2, z + .4), (19.2, z + 2), (18, z + 2.4)], 'hull', 40, c=Vector())
    def b5(m):
        for s, h in ((-1, 192), (1, 168)):
            m.box(s * 14, 0, 0, 20, 30, h, 'glass', 0); m.box(s * 14, 0, h, 21, 31, 2, 'hull', .1); m.box(s * 24.2, 0, 0, 1, 6, h + 14, 'hull', .1)
        for z in (72, 132):
            m.box(0, 0, z, 10, 12, 7, 'band', 0)
    def b6(m):
        for i in range(5):
            w = 40 - i * 6; m.box(0, 0, i * 48, w, w, 48, 'band' if i % 2 else 'grid', 0); m.box(0, 0, i * 48 + 47, w + 1, w + 1, 1.6, 'hull', .1)
        m.cyl((0, 0, 240), (0, 0, 262), 7, 'hull', 8, 2); m.cyl((0, 0, 262), (0, 0, 296), .8, 'hull', 6, .1)
    def b7(m):
        m.box(0, 0, 0, 46, 46, 36, 'grid', 0); m.box(8, 6, 36, 26, 30, 24, 'band', 0); roof(m, 26, 30, 60); m.box(-16, 0, 36, 10, 42, 1, 'leaf_light', 0); garden(m, 20.5, 37)
    def b8(m):
        m.prism(octagon(17), 0, 132, 'band'); m.prism(octagon(27), 132, 135, 'hull', .3); m.prism(octagon(26), 135, 135.2, 'deck'); m.prism(octagon(27.1), 133, 133.6, 'glow_cyan')
        garden(m, 21, 135.2); m.prism(octagon(9), 135, 156, 'glass'); m.prism(octagon(10), 156, 158, 'hull')
    for i, f in enumerate((b1, b2, b3, b4, b5, b6, b7, b8)):
        m = Mesh()
        f(m)
        m.finish(f'b{i + 1}')


# ---------------------------------------------------------------- lightmap
def bake(hub, detail, size=2048, samples=96):
    lm = hub.data.uv_layers.new(name='lm')
    hub.data.uv_layers.active = lm
    bpy.context.view_layer.objects.active = hub
    hub.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=rad(60), island_margin=.0007, area_weight=0, margin_method='FRACTION')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0007, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    print('unwrapped', flush=True)

    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.max_bounces, scene.cycles.diffuse_bounces = samples, 5, 4
    w = scene.world = bpy.data.worlds.new('w')
    w.use_nodes = True
    N, L = w.node_tree.nodes.new, w.node_tree.links.new
    co, mp, env = N('ShaderNodeTexCoord'), N('ShaderNodeMapping'), N('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(f'{SRC}/sky4k.hdr')
    mp.inputs['Rotation'].default_value[2] = SKY_TURN
    L(co.outputs['Generated'], mp.inputs[0]); L(mp.outputs[0], env.inputs[0])
    clamp = N('ShaderNodeVectorMath')  # the lamp is the sun, so take it out of the sky
    clamp.operation = 'MINIMUM'
    clamp.inputs[1].default_value = (3, 3, 3)
    L(env.outputs[0], clamp.inputs[0])
    sep, mix = N('ShaderNodeSeparateXYZ'), N('ShaderNodeMix')
    mix.data_type = 'RGBA'
    step = N('ShaderNodeMath')
    step.operation = 'GREATER_THAN'
    step.inputs[1].default_value = 0
    L(co.outputs['Generated'], sep.inputs[0]); L(sep.outputs[2], step.inputs[0]); L(step.outputs[0], mix.inputs[0])
    mix.inputs[6].default_value = (.42, .46, .5, 1)  # sunlit city haze below the horizon
    L(clamp.outputs[0], mix.inputs[7])
    bg = w.node_tree.nodes['Background']
    L(mix.outputs[2], bg.inputs[0])

    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.color, sun.data.angle = 7.5, (1, .9, .76), rad(.6)
    to = Vector((cos(SUN_AZ) * cos(SUN_EL), sin(SUN_AZ) * cos(SUN_EL), sin(SUN_EL)))
    sun.rotation_euler = to.to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(sun)

    for o in scene.objects:
        o.hide_render = o.type == 'MESH' and o not in (hub, detail)
    img = bpy.data.images.new('lm', size, size, float_buffer=True)
    for m in hub.data.materials:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        m.node_tree.nodes.active = t
    total = np.zeros(size * size * 4, np.float32)
    buf = np.empty_like(total)
    scene.render.bake.margin = 3
    for sun_on, what in ((False, {'DIRECT', 'INDIRECT'}), (True, {'INDIRECT'})):
        sun.hide_render = not sun_on
        bg.inputs[1].default_value = 0 if sun_on else 1
        for n in MATS:  # emitters are counted once, in the first pass
            if MATS[n][3]:
                bpy.data.materials[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0 if sun_on else MATS[n][3]
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=what, use_clear=True, margin=3)
        img.pixels.foreach_get(buf)
        total += buf
        print('baked', what, 'mean', buf.mean(), flush=True)
    img.pixels.foreach_set(total)
    img.pack()

    # denoise in the compositor, then store linear/4 as sRGB
    scene.use_nodes = True
    ct = scene.node_tree
    ct.nodes.clear()
    i, dn, out = ct.nodes.new('CompositorNodeImage'), ct.nodes.new('CompositorNodeDenoise'), ct.nodes.new('CompositorNodeComposite')
    mul = ct.nodes.new('CompositorNodeMixRGB')
    mul.blend_type = 'MULTIPLY'
    mul.inputs[2].default_value = (.25, .25, .25, 1)
    i.image = img
    ct.links.new(i.outputs[0], dn.inputs[0]); ct.links.new(dn.outputs[0], mul.inputs[1]); ct.links.new(mul.outputs[0], out.inputs[0])
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    for o in scene.objects:
        o.hide_render = True
    r = scene.render
    r.resolution_x = r.resolution_y = size
    scene.cycles.samples = 1
    scene.view_settings.view_transform = 'Standard'
    r.image_settings.file_format, r.image_settings.quality = 'WEBP', 90
    r.filepath = f'{OUT}/lightmap.webp'
    bpy.ops.render.render(write_still=True)
    for n in MATS:
        if MATS[n][3]:
            bpy.data.materials[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = MATS[n][3]
    for m in hub.data.materials:
        m.node_tree.nodes.remove(m.node_tree.nodes.active)
    bpy.data.objects.remove(sun)
    bpy.data.objects.remove(cam)


h, hd = hub()
for f in (pad, van, car, drone, crates, arm, courier, city):
    f()
if 'nobake' not in FLAGS:
    bake(h, hd)
h.data.uv_layers.active_index = 0
bpy.ops.export_scene.gltf(filepath=f'{OUT}/world.glb', export_format='GLB', export_apply=False, export_animations=False, export_yup=True, export_image_format='NONE', export_extras=False, export_cameras=False, export_lights=False)
bpy.ops.wm.save_as_mainfile(filepath='/dev/shm/world.blend') if 'keep' in FLAGS else None
