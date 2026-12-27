# Models everything in the game, bakes the neon lighting of the fixed scenery, exports assets/world.glb + assets/light_*.webp.
#   blender -b --factory-startup -P tools/build_assets.py -- ASSET_DIR [nobake]
# Blender axes: x right, y away from the camera, z up, metres. glTF turns that into three.js x, z = -y, y up.
# People face -y. Vehicles point along +x with their tail at the origin. Positions here must match src/layout.js.
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Matrix, Vector
from math import pi, sin, cos, radians as rad

OUT, *FLAGS = sys.argv[sys.argv.index('--') + 1:]
random.seed(4)
T = Vector((0, 0, 0))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
CJK = bpy.data.fonts.load(os.path.abspath(OUT + '/michroma-400.woff2'))

# name: (rgb, roughness, metalness, emission strength). The part before '_' picks the texture set in gfx.js.
MATS = {
    'floor': ((0.46,0.5,0.56), .6, 0, 0), 'wet': ((0.1,0.12,0.16), .3, 0, 0), 'asphalt': ((0.15,0.17,0.21), .7, 0, 0), 'brick': ((0.5,0.55,0.62), .8, 0, 0), 'wall': ((0.62,0.66,0.72), .8, 0, 0), 'wall_dark': ((0.13,0.16,0.22), .8, 0, 0),
    'corr': ((0.42,0.47,0.54), .5, .5, 0), 'shutter': ((0.5,0.55,0.62), .5, .4, 0), 'plate': ((0.62,0.66,0.72), .4, .8, 0), 'plate_dark': ((0.14,0.17,0.23), .45, .7, 0), 'rust': ((0.4,0.44,0.51), .6, .4, 0),
    'rust_yellow': ((0.86,0.31,0.035), .55, .2, 0), 'rust_teal': ((0.05,0.28,0.42), .55, .2, 0), 'rust_red': ((0.6,0.64,0.7), .55, .2, 0), 'card': ((0.56,0.6,0.66), .85, 0, 0), 'flats': ((.5, .5, .5), .8, 0, .8), 'tower': ((.5, .5, .5), .5, 0, .8),
    'paint_dark': ((0.035,0.048,0.075), .4, .3, 0), 'paint_black': ((0.014,0.018,0.026), .55, 0, 0), 'paint_steel': ((0.55,0.59,0.65), .3, .9, 0), 'paint_yellow': ((0.86,0.33,0.04), .4, .1, 0), 'paint_road': ((0.80,0.52,0.02), .6, 0, 0), 'paint_white': ((0.74,0.78,0.83), .35, .1, 0),
    'paint_glass': ((0.012,0.02,0.035), .06, .5, 0), 'paint_body': ((0.72,0.76,0.81), .25, .6, 0), 'paint_accent': ((0.86,0.3,0.035), .3, .3, 0), 'paint_tape': ((0.84,0.32,0.04), .3, 0, 0), 'paint_line': ((0.7,0.75,0.8), .7, 0, 0), 'paint_leaf': ((0.05,0.2,0.06), .8, 0, 0),
    'cloth_jacket': ((0.6,0.64,0.7), .72, 0, 0), 'cloth_trim': ((0.85,0.3,0.035), .65, 0, 0), 'cloth_pants': ((0.06,0.075,0.11), .85, 0, 0), 'cloth_boot': ((0.62,0.66,0.72), .5, 0, 0), 'cloth_glove': ((0.05,0.06,0.08), .6, 0, 0),
    'cloth_skin': ((.45, .24, .16), .55, 0, 0), 'cloth_hair': ((.03, .02, .03), .45, 0, 0), 'cloth_sofa': ((0.62,0.66,0.72), .8, 0, 0), 'suit_shell': ((0.74,0.78,0.83), .3, .35, 0), 'suit_joint': ((0.04,0.05,0.07), .5, .4, 0),
    'decal': ((1, 1, 1), .8, 0, 0), 'cloth_red': ((0.8,0.28,0.04), .8, 0, 0), 'cloth_blue': ((0.05,0.22,0.38), .8, 0, 0), 'cloth_pale': ((0.62,0.66,0.72), .8, 0, 0), 'paint_wood': ((0.36,0.4,0.47), .7, 0, 0),
    'floor_b': ((.44,.23,.14), .5, 0, 0), 'band_a': ((.34,.045,.05), .5, 0, 0), 'band_b': ((.66,.13,.04), .5, 0, 0), 'band_c': ((.82,.34,.05), .5, 0, 0), 'band_d': ((.84,.58,.16), .5, 0, 0), 'band_e': ((.05,.36,.34), .5, 0, 0), 'paint_beige': ((0.6,0.64,0.7), .5, 0, 0),
    'tag': ((.8, .8, .8), .4, 0, 0),
    'glow_cyan': ((0.32,0.86,1), .5, 0, 9), 'glow_pink': ((1,0.36,0.09), .5, 0, 10), 'glow_amber': ((1,0.5,0.14), .5, 0, 9), 'glow_violet': ((0.5,0.62,1), .5, 0, 10), 'glow_green': ((0.3,1,0.66), .5, 0, 6), 'glow_red': ((1,0.08,0.04), .5, 0, 7),
    'glow_soft': ((0.62,0.86,1), .5, 0, 2.2), 'glow_white': ((0.86,0.93,1), .5, 0, 4.2), 'glow_cool': ((0.8,0.92,1), .5, 0, 3.4), 'glow_flick': ((1,0.42,0.1), .5, 0, 9), 'glow_screen': ((0.18,0.6,0.85), .5, 0, 4), 'glow_thrust': ((0.32,0.66,1), .5, 0, 9),
}
SIZE = {'floor': 4, 'wet': 5, 'asphalt': 5, 'brick': 4.4, 'corr': 2, 'shutter': 2.4, 'wall': 3, 'plate': 1.6, 'rust': 1.8, 'card': 1.1, 'flats': 15, 'tower': 17, 'cloth': .5, 'glow': 1.0}
for name, (rgb, rough, metal, emit) in MATS.items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    if emit and name.startswith('glow'):
        b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (*rgb, 1), emit
MAT_INDEX = {n: i for i, n in enumerate(MATS)}
FACADES = ()

class Mesh:
    """One exported object. Every primitive appends to a single bmesh through the current transform `at`."""

    def __init__(self):
        self.bm = bmesh.new()
        self.done = self.bm.faces.layers.int.new('uvdone')
        self.uv = self.bm.loops.layers.uv.new('uv')
        self.at = Matrix()
        self.skin = None                       # set to a function of position returning {bone: weight}
        self.dl = self.bm.verts.layers.deform.new('d')
        self.groups = []

    def _place(self, verts, mat, bevel, segs, recalc=False):
        faces = list({f for v in verts for f in v.link_faces})
        for f in faces:
            f.material_index = MAT_INDEX[mat]
        if recalc:
            bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        if bevel:
            edges = [e for e in {e for v in verts for e in v.link_edges} if len(e.link_faces) == 2 and e.calc_face_angle() > .45]
            r = bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=segs, profile=.5, affect='EDGES', clamp_overlap=True, material=-1)
            verts = list({v for f in r['faces'] for v in f.verts} | {v for v in verts if v.is_valid})
        if self.skin:
            for v in verts:
                for bone, w in self.skin(v.co).items():
                    if w > .001:
                        if bone not in self.groups:
                            self.groups.append(bone)
                        v[self.dl][self.groups.index(bone)] = w
        return verts

    def box(self, x, y, z, w, d, h, mat='hull', bevel=.04, rot=0, segs=1, tilt=(0, 0)):
        """Centred on x, y; z is the bottom. Bevelled boxes get a generous moulded edge, except cladding, which must butt together."""
        thin = min(w, d, h)
        if bevel and mat not in ('wall', 'wall_dark', 'floor', 'brick', 'wet', 'asphalt'):
            bevel, segs = min(bevel * 2.2, thin * .34), max(segs, 3 if thin > .07 else 2 if thin > .025 else 1)
        m = self.at @ Matrix.Translation((x, y, z + h / 2)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Diagonal((w, d, h, 1))
        return self._place(bmesh.ops.create_cube(self.bm, size=1, matrix=m)['verts'], mat, bevel, segs)

    def cyl(self, a, b, r, mat='hull', n=16, r2=None, bevel=0):
        a, b = Vector(a), Vector(b)
        d = b - a
        n = max(n, 32 if r > .15 else 16 if r > .035 else 8)
        m = self.at @ Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        return self._place(bmesh.ops.create_cone(self.bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length, matrix=m)['verts'], mat, bevel, 2)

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

    def puff(self, c, r, mat, e=.45, n=24):
        """Cushion: a sphere pushed out towards a box; e = 1 is a ball, 0 a box."""
        vs = self.ball(c, r, mat, n)
        back = (self.at @ Matrix.Translation(c) @ Matrix.Diagonal((*r, 1)))
        inv = back.inverted()
        for v in vs:
            v.co = back @ Vector([math.copysign(abs(q) ** e, q) for q in inv @ v.co])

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
        size = SIZE.get(mat.split('_')[0], 2)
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

    def text(self, body, x, y, z, size, mat, depth=.03, upright=False, rot=0, bold=0):
        """Sign lettering standing on the xz plane, facing -y. upright stacks the characters."""
        for i, ch in enumerate(body if upright else [body]):
            cu = bpy.data.curves.new('t', 'FONT')
            cu.body, cu.size, cu.align_x, cu.align_y, cu.resolution_u, cu.font, cu.extrude = ch, size * 1.12, 'CENTER', 'CENTER', 2, CJK, depth / 2; cu.offset = bold
            o = bpy.data.objects.new('t', cu)
            me = o.to_mesh()
            m = self.at @ Matrix.Translation((x, y, z - i * size * 1.05)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(pi / 2, 4, 'X')
            vs = [self.bm.verts.new(m @ v.co) for v in me.vertices]
            for p in me.polygons:
                try:
                    self.bm.faces.new([vs[k] for k in p.vertices]).material_index = MAT_INDEX[mat]
                except ValueError:
                    pass
            bpy.data.objects.remove(o)

    def tube(self, rings, mat, n=16, p=2.3, steps=4, bumps=0):
        """limb() with the rings joined by a smooth spline; bumps adds cloth folds."""
        R = [Vector(r) if len(r) < 5 else r for r in rings]
        out = []
        for i in range(len(R) - 1):
            a, b, c, d = R[max(0, i - 1)], R[i], R[i + 1], R[min(len(R) - 1, i + 2)]
            for k in range(steps):
                t = k / steps
                out.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in range(5)))
        out.append(tuple(R[-1]))
        if bumps:
            out = [(z, x, y, rx * (1 + bumps * sin(i * 2.4)), ry * (1 + bumps * sin(i * 2.4 + 1))) for i, (z, x, y, rx, ry) in enumerate(out)]
        return self.limb(out, mat, n, p)

    def decal(self, c, r, cw, ch, x, y, z, w, h, face='-y', off=.006):
        """A quad showing cells c, r (from the top left, 8 x 8) of the decal sheet drawn in src/decals.js. x, y, z is its centre."""
        U, N = {'-y': ((1, 0, 0), (0, -1, 0)), '+x': ((0, 1, 0), (1, 0, 0)), '-x': ((0, -1, 0), (-1, 0, 0)), 'up': ((1, 0, 0), (0, 0, 1)), '+y': ((-1, 0, 0), (0, 1, 0))}[face]
        U, N = Vector(U), Vector(N); V = N.cross(U)
        o = Vector((x, y, z)) + N * off
        vs = [self.bm.verts.new(self.at @ (o + U * (a * w / 2) + V * (b * h / 2))) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = self.bm.faces.new(vs)
        f.material_index = MAT_INDEX['decal']
        f[self.done] = 1
        for l, (a, b) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            l[self.uv].uv = ((c + a * cw) / 8, 1 - (r + (1 - b) * ch) / 8)

    def rail(self, pts, h=1.1, gap=1.8):
        pts = [Vector(p) for p in pts]
        for a, b in zip(pts, pts[1:]):
            for z, r in ((h, .045), (h * .55, .025)):
                self.cyl(a + Vector((0, 0, z)), b + Vector((0, 0, z)), r, 'paint_yellow' if z == h else 'paint_steel', 6)
            k = max(1, round((b - a).length / gap))
            for i in range(k + 1):
                p = a.lerp(b, i / k)
                self.cyl(p, p + Vector((0, 0, h)), .035, 'paint_steel', 6)

    def finish(self, name, origin=(0, 0, 0), parent=None, rig=None):
        for f in self.bm.faces:
            f.smooth = True
            if not f[self.done]:
                n = f.normal
                ax = max(range(3), key=lambda i: abs(n[i]))
                size = SIZE.get(list(MATS)[f.material_index].split('_')[0], 2)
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
        for g in self.groups:
            o.vertex_groups.new(name=g)
        if rig:
            o.parent = rig
            o.modifiers.new('rig', 'ARMATURE').object = rig
        if parent:
            o.parent = parent
        o.location = origin
        print(f'{name}: {len(me.polygons)} faces', flush=True)
        return o


class Hull:
    """Streamlined body along x: a rounded-box section swept through (x, half width, bottom, top) stations on a smooth curve."""

    def __init__(self, stations, p=4, cy=0, steps=8):
        self.p, self.cy, self.rings = p, cy, []
        S = [stations[0], *stations, stations[-1]]
        for a, b, c, d in zip(S, S[1:], S[2:], S[3:]):
            for k in range(steps):
                t = k / steps
                self.rings.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in range(4)))
        self.rings.append(stations[-1])

    def at(self, x):
        xs = [q[0] for q in self.rings]
        return [float(np.interp(x, xs, [q[j] for q in self.rings])) for j in range(4)]

    def point(self, ring, t, off=0):
        x, w, z0, z1 = ring
        c, q = cos(t), sin(t)
        return (x, self.cy + math.copysign(abs(c) ** (2 / self.p), c) * (w + off), (z0 + z1) / 2 + math.copysign(abs(q) ** (2 / self.p), q) * ((z1 - z0) / 2 + off))

    def angle(self, ring, z):
        """Section angle of the +y flank at height z."""
        q = max(-1, min(1, (z - (ring[2] + ring[3]) / 2) / ((ring[3] - ring[2]) / 2)))
        return math.copysign(math.asin(abs(q) ** (self.p / 2)), q)

    def solid(self, m, mat, n=44):
        m.loft([[self.point(g, 2 * pi * i / n) for i in range(n)] for g in self.rings], mat)

    def skin(self, m, mat, x0, x1, lo, hi=None, sides=(1, -1), off=.006, nx=14, nt=16):
        """A pane hugging the body from x0 to x1: between heights lo and hi on each flank, or from lo right over the top if hi is None."""
        for s in ((1,) if hi is None else sides):
            rows = []
            for i in range(nx + 1):
                g = self.at(x0 + (x1 - x0) * i / nx)
                a = self.angle(g, lo); b = pi - a if hi is None else self.angle(g, min(hi, g[3] - .02))
                rows.append([m.bm.verts.new(m.at @ Vector(self.point(g, t if s > 0 else pi - t, off))) for t in (a + (b - a) * k / nt for k in range(nt + 1))])
            for A, B in zip(rows, rows[1:]):
                for k in range(nt):
                    q = (A[k], A[k + 1], B[k + 1], B[k])
                    m.bm.faces.new(q if s > 0 else q[::-1]).material_index = MAT_INDEX[mat]


def pod(m, x, y, z, l=1.1, w=.17, h=.34, mat='paint_dark'):
    """Streamlined hover-jet housing."""
    Hull([(x - l / 2, w * .2, z + h * .35, z + h * .6), (x - l * .38, w * .8, z + h * .08, z + h * .92), (x, w, z, z + h), (x + l * .38, w * .8, z + h * .08, z + h * .92), (x + l / 2, w * .2, z + h * .35, z + h * .6)], 3, y, 5).solid(m, mat, 24)


def pipe(m, pts, r, mat='rust', n=8):
    for a, b in zip(pts, pts[1:]):
        m.cyl(a, b, r, mat, n)
        m.ball(b, r * 1.25, mat, 8)


def cable(m, a, b, sag, r=.018):
    a, b = Vector(a), Vector(b)
    pts = [a.lerp(b, t / 10) - Vector((0, 0, sag * 4 * (t / 10) * (1 - t / 10))) for t in range(11)]
    for p, q in zip(pts, pts[1:]):
        m.cyl(p, q, r, 'paint_black', 5)


BANDS = ('band_a', 'band_b', 'band_c', 'band_d', 'band_e')


def ribbon(m, pts, y, w, face=-1, mats=BANDS):
    """Parallel stripes following pts [(x, z)] on a wall facing -y (face -1) or +y; the first stripe is the lowest."""
    P = [Vector((a, 0, b)) for a, b in pts]
    N = []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); N.append(Vector((-d.z, 0, d.x)))
    for k, mat in enumerate(mats):
        for i in range(len(P) - 1):
            q = [P[i] + N[i] * k * w, P[i + 1] + N[i + 1] * k * w, P[i + 1] + N[i + 1] * (k + 1) * w, P[i] + N[i] * (k + 1) * w]
            vs = [m.bm.verts.new(m.at @ Vector((v.x, y, v.z))) for v in (q if face < 0 else q[::-1])]
            m.bm.faces.new(vs).material_index = MAT_INDEX[mat]


def bend(a, b, r=.7, n=8):
    """Path from the level of a to the level of b through two quarter turns, 80s airline style."""
    (x0, z0), (x1, z1), up = a, b, 1 if b[1] > a[1] else -1
    r = min(r, abs(z1 - z0) / 2); mid = (x0 + x1) / 2
    A = [(mid - r + sin(t) * r, z0 + up * (r - cos(t) * r)) for t in (pi / 2 * i / n for i in range(n + 1))]
    B = [(mid + r - cos(t) * r, z1 - up * (r - sin(t) * r)) for t in (pi / 2 * i / n for i in range(n + 1))]
    return [a, *A, *(B if abs(z1 - z0) > 2 * r + .01 else B[1:]), b]


def crt(m, x, y, z, w=.6, body='paint_white'):
    """Slim display on a foot, facing -y."""
    h = w * .7
    m.box(x, y, z, w * .4, w * .25, .02, body, .006); m.box(x, y + .03, z, .04, .03, h * .5, body, .006); m.box(x, y, z + h * .22, w, .035, h * .8, body, .014, segs=2); m.box(x, y - .02, z + h * .25, w * .94, .01, h * .74, 'glow_screen', 0)


def cabinet(m, x, y, z, a, b):
    """Arcade cabinet facing -y."""
    side = [(.42, 0), (-.30, 0), (-.36, .85), (-.42, .95), (-.12, 1.10), (-.04, 1.55), (-.30, 1.62), (-.28, 1.86), (.42, 1.86)]
    m.loft([[(x + q * .36, y + c, z + d) for c, d in side] for q in (-1, 1)], a, bevel=.03, segs=3)
    for q in (-1, 1):
        m.box(x + q * .366, y + .08, z + .30, .012, .62, .10, b, 0); m.box(x + q * .366, y + .08, z + .44, .012, .62, .10, 'band_d', 0); m.box(x + q * .366, y + .08, z + .58, .012, .62, .10, 'band_e', 0)
    m.box(x, y - .10, z + 1.13, .60, .03, .42, 'paint_black', .01, tilt=(rad(-10), 0)); m.box(x, y - .125, z + 1.17, .48, .02, .34, 'glow_screen', 0, tilt=(rad(-10), 0))
    m.box(x, y - .305, z + 1.65, .62, .02, .18, 'glow_amber', 0); m.box(x, y - .30, z + .955, .62, .2, .04, 'paint_dark', .01, tilt=(rad(20), 0))
    m.cyl((x - .15, y - .3, z + .97), (x - .15, y - .32, z + 1.09), .01, 'paint_steel', 6); m.ball((x - .15, y - .32, z + 1.1), .026, 'rust_red', 10)
    for k in range(4):
        m.cyl((x + .02 + k * .07, y - .3, z + .98), (x + .02 + k * .07, y - .305, z + 1.012), .022, ('rust_red', 'paint_yellow', 'rust_teal', 'paint_white')[k], 10)
    m.box(x, y - .335, z + .35, .22, .02, .3, 'paint_steel', .01); m.box(x - .05, y - .35, z + .5, .02, .012, .04, 'glow_red', 0); m.box(x + .05, y - .35, z + .5, .02, .012, .04, 'glow_red', 0)


def ac(m, x, y, z, s=1):
    m.box(x, y, z, 1.0 * s, .5 * s, .75 * s, 'plate', .03)
    m.cyl((x - .12 * s, y - .25 * s, z + .38 * s), (x - .12 * s, y - .28 * s, z + .38 * s), .3 * s, 'paint_dark', 20)
    for k in range(6):
        m.box(x + .34 * s, y - .26 * s, z + (.12 + k * .09) * s, .22 * s, .02, .04 * s, 'paint_dark', 0)


def vending(m, x, y, z, glow, word):
    m.box(x, y, z, 1.1, .8, 2.0, 'paint_dark', .04)
    m.box(x - .12, y - .405, z + .7, .72, .02, 1.05, glow, .01)
    for r in range(4):
        for c in range(4):
            m.cyl((x - .38 + c * .17, y - .45, z + .74 + r * .26), (x - .38 + c * .17, y - .45, z + .92 + r * .26), .05, random.choice(('paint_accent', 'rust_teal', 'paint_white', 'paint_yellow')), 8)
        m.box(x - .12, y - .43, z + .71 + r * .26, .72, .1, .02, 'paint_steel', 0)
    m.box(x + .39, y - .41, z + .9, .2, .03, .5, 'paint_steel', .01)
    m.box(x + .39, y - .43, z + 1.2, .12, .02, .1, 'glow_green', 0)
    m.box(x - .1, y - .41, z + .25, .7, .03, .25, 'paint_black', .01)
    m.text(word, x, y - .42, z + 1.86, .17, glow)


def tyre(m, x, y, z, r, w):
    m.cyl((x, y - w / 2, z), (x, y + w / 2, z), r, 'paint_black', 24, bevel=.03)


# ---------------------------------------------------------------- the garage, its street and alley
def open_top(o, area, z):
    """Take away what hangs over a room, so it can be seen from above."""
    x0, x1, y0, y1 = area
    b = bmesh.new(); b.from_mesh(o.data)
    gone = [f for f in b.faces if all(v.co.z > z and x0 < v.co.x < x1 and y0 < v.co.y < y1 for v in f.verts)]
    bmesh.ops.delete(b, geom=gone, context='FACES'); b.to_mesh(o.data); b.free()
    return o


# how much deeper the building is than one row of units. The street begins after it. Must match FRONT in src/layout.js
FRONT = 8.4
GATES = .5, -6.9  # the two doors to the alley, one into each drop area. Must match GATES in src/layout.js
# goods lifts in the middle of the building: x of the middle of each belt, y where it starts, and which way along y it runs. People work at the side away from the other lift. Must match GOODS in src/layout.js
GOODS = (-.86, -6.32, 1), (.86, -3.4, -1)
SHAFTS = [(x - .84, x + .84) + tuple(sorted((y - d * .02, y - d * 2.0))) for x, y, d in GOODS]
CREW = (5.26, 6.92, 4.35, 5.3)  # the crew's lift


def pierced(m, area, z, h, mat, holes=()):
    """A floor over x0, x1, y0, y1 with rectangular holes in it."""
    x0, x1, y0, y1 = area; ys = sorted({y0, y1, *(min(max(v, y0), y1) for q in holes for v in q[2:])})
    for a, b in zip(ys, ys[1:]):
        x = x0
        for q in sorted(q for q in holes if q[2] < b - 1e-6 and q[3] > a + 1e-6):
            m.box((x + q[0]) / 2, (a + b) / 2, z, q[0] - x, b - a, h, mat, 0); x = q[1]
        m.box((x + x1) / 2, (a + b) / 2, z, x1 - x, b - a, h, mat, 0)


LAMPS = 3.2, .2, -3.0, -6.2, -9.4  # rows of ceiling lights
DOCKS = (3.4, .6, -2.2, -5.0, -7.8, -10.6)


def base():
    m = Mesh()
    m.box(0, 1 - FRONT / 2, -.2, 14, 8 + FRONT, .2, 'floor', 0)
    m.box(10.9, 1 - FRONT / 2, -.2, 7.8, 8.4 + FRONT, .195, 'asphalt', .02)          # dock apron
    m.box(4, -4.1 - FRONT, -.2, 40, 2.2, .16, 'wall', .03)                # pavement
    for k in range(16):
        m.box(-15 + k * 2.5, -4.1 - FRONT, -.05, .03, 2.2, .012, 'wall_dark', 0)
    m.box(4, -5.28 - FRONT, -.2, 40, .18, .19, 'plate_dark', .03)          # kerb
    m.loft([[(x, y, -.16) for x, y in ((-26, -32), (34, -32), (34, 14), (-26, 14))], [(x, y, -.15) for x, y in ((-26, -32), (34, -32), (34, 14), (-26, 14))]], 'wet')
    for k in range(9):
        m.box(-22 + k * 6, -11 - FRONT, -.149, 2.6, .16, .004, 'paint_line', 0)
    for z, c in ((1.95, 'band_c'), (2.02, 'band_d'), (2.09, 'band_e')):
        m.box(-.82, 4.992, z, 12.16, .012, .05, c, 0)
    for x in (-6.86, -2.98):
        m.box(x, 1.0, .0, .03, 4.6, .006, 'glow_cyan', 0); m.box(x, -6.88, .0, .03, 4.5, .006, 'glow_cyan', 0)
    for k in range(6):  # ribs with light behind them
        x = -6.0 + k * 2.0
        m.box(x, 4.90, 0, .16, .2, 3.4, 'plate', .03); m.box(x + .10, 4.94, .15, .02, .06, 3.0, 'glow_cool', 0)
    for y in (3.0, -1.75, -4.65, -9.15, -10.95):
        m.box(-6.93, y, .3, .08, .10, 2.5, 'glow_cool', .01)
    # floor paint: drop zone, walkway, docks
    for lo, hi in ((-1.4, 3.4), (-9.25, -4.5)):  # the drop zone, one pen at each door, with the way to the lift up between them
        for a in ((-6.75, hi, -3.05, hi), (-6.75, lo, -3.05, lo), (-6.75, lo, -6.75, hi), (-3.05, lo, -3.05, hi)):
            m.box((a[0] + a[2]) / 2, (a[1] + a[3]) / 2, 0, abs(a[2] - a[0]) + .1, abs(a[3] - a[1]) + .1, .004, 'paint_line', 0)
    for g in GATES:  # tipping plate inside each door
        m.box(-6.25, g, 0, .95, 2.9, .006, 'plate_dark', 0)
        for k in range(9):
            m.box(-6.25, g - 1.3 + k * .325, .006, .85, .07, .004, 'rust_yellow', 0)

    def arrows(x0, x1, y, mat):  # lit chevrons in the floor, pointing right
        n = round((x1 - x0) / .62)
        for k in range(n):
            for s in (-1, 1):
                m.box(x0 + (k + .5) * (x1 - x0) / n, y + s * .13, .001, .36, .07, .005, mat, 0, rot=-s * .8)
    arrows(-5.5, -2.4, -2.95, 'glow_cyan'); arrows(2.4, 7.0, -3.6, 'glow_amber')  # in to the lift up, and from the lift down out to the docks
    for y in DOCKS:
        for s in (-1, 1):
            m.box(10.6, y + s * 1.25, -.004, 6, .09, .004, 'paint_line', 0)
        m.box(7.25, y, -.004, .22, 2.1, .006, 'paint_yellow', 0)
    # shell: back wall, side walls with the doors to the alley
    for a, b in ((-7.2, 5.26), (6.92, 7.2)):  # open where the crew's lift stands
        m.box((a + b) / 2, 5.12, 0, b - a, .24, 3.45, 'wall', 0); m.box((a + b) / 2, 5.35, 0, b - a, .24, 3.7, 'brick', 0)
    for y, w in ((3.75, 2.7), (-3.2, 3.6), (-10.1, 2.6)):
        m.box(-7.12, y, 0, .24, w, 3.45, 'wall', 0); m.box(-7.35, y, 0, .24, w, 3.7, 'brick', 0)
    for g in GATES:
        m.box(-7.12, g, 2.95, .24, 3.8, .5, 'wall', 0); m.box(-7.35, g, 2.95, .24, 3.8, .75, 'brick', 0)
        m.cyl((-7.0, g - 1.8, 3.12), (-7.0, g + 1.8, 3.12), .2, 'shutter', 16)
        for y in (g - 1.9, g + 1.9):
            m.box(-7.12, y, 0, .34, .14, 3.0, 'rust_yellow', .02)
    for x, y in ((-7.1, -11.35), (7.1, -11.35), (7.1, -2.95), (7.1, 5.1)):
        m.box(x, y, 0, .4, .4, 3.45, 'plate_dark', .03)
        m.box(x, y, 0, .46, .46, 1.1, 'rust_yellow', .03)
        for k in range(3):
            m.box(x, y - .235, .15 + k * .33, .48, .012, .14, 'paint_black', 0, tilt=(0, rad(24)))
    # ceiling lights
    for x, y in ((x, y) for x in (-5.2, -1.8, 1.7, 5.3) for y in LAMPS):
        m.box(x, y, 3.0, 1.7, .22, .08, 'paint_dark', .02); m.box(x, y, 2.97, 1.55, .1, .04, 'glow_white' if x < 0 else 'glow_cool', 0)
        for s in (-.6, .6):
            m.cyl((x + s, y, 3.06), (x + s, y, 3.45), .012, 'paint_black', 5)
    # services on the back wall, all above head height so nobody walks through them
    pipe(m, [(-6.9, 4.85, 2.75), (5.1, 4.85, 2.75), (5.1, 4.85, 3.4)], .07, 'rust')
    pipe(m, [(-6.9, 4.88, 2.55), (-2.2, 4.88, 2.55), (-2.2, 4.88, 1.6)], .045, 'rust_red')
    pipe(m, [(-6.9, 4.9, 2.92), (5.2, 4.9, 2.92)], .035, 'plate')
    for x in (-5.6, -4.1):
        m.box(x, 4.86, 1.35, 1.0, .26, .9, 'plate_dark', .02); m.box(x - .2, 4.72, 1.6, .4, .02, .36, 'glow_screen', 0)
        for k in range(5):
            m.box(x + .18 + (k % 3) * .11, 4.72, 1.6 + (k // 3) * .16, .05, .02, .05, random.choice(('glow_green', 'glow_amber', 'glow_red')), 0)
    m.box(1.0, 4.93, 1.75, 3.0, .1, .62, 'paint_dark', .03); m.text('NIGHT SHIFT', 1.0, 4.86, 2.08, .34, 'glow_pink', .02); ribbon(m, [(-.35, 1.79), (2.35, 1.79)], 4.87, .02)  # where the goods lifts used to be
    m.box(3.95, 4.74, 2.05, 1.9, .5, .05, 'plate', .01)
    for x in (3.1, 4.8):
        m.box(x, 4.74, 1.75, .05, .45, .3, 'plate_dark', .01)
    x = 3.05
    while x < 4.55:
        w, h = random.uniform(.25, .5), random.uniform(.18, .36)
        m.box(x + w / 2, 4.74, 2.1, w * .92, .36, h, random.choice(('card', 'card', 'plate_dark', 'rust_teal', 'paint_dark')), .01)
        x += w
    m.box(-1.75, 4.93, 2.02, 1.2, .1, .40, 'paint_dark', .03); m.box(-1.75, 4.875, 2.05, 1.12, .02, .34, 'glow_soft', 0); m.text('ON SHIFT', -1.75, 4.86, 2.22, .21, 'band_a', .01)
    for z in (.55, 1.0):
        m.box(-6.94, 3.6, z + .4, .1, 1.7, .05, 'plate', .01)
    for k in range(6):
        m.cyl((-6.86, 2.95 + k * .25, 1.0), (-6.86, 2.95 + k * .25, 1.0 + random.uniform(.12, .3)), .05, random.choice(('rust_red', 'rust_teal', 'paint_white', 'paint_yellow')), 10)
    # the wall you can see under the ceiling: graffiti, posters, cable runs, all flat enough to work beside
    for x, z, w, h, c in ((-1.68, 1.35, .5, .7, 'rust_teal'),):
        m.box(x, 4.985, z, w, .012, h, c, 0, tilt=(0, random.uniform(-.05, .05))); m.box(x, 4.975, z + h * .55, w * .7, .012, h * .28, 'paint_white', 0); m.box(x, 4.975, z + h * .2, w * .6, .012, .04, 'paint_black', 0)
    for z, c in ((.16, 'paint_black'), (.22, 'rust_red'), (.28, 'paint_black')):
        m.cyl((-6.9, 4.96, z), (5.22, 4.96, z), .022, c, 6)
    for x in (-6.4, -1.25):
        m.box(x, 4.93, .05, .3, .12, .42, 'plate_dark', .02); m.box(x + .06, 4.865, .3, .05, .01, .05, 'glow_green', 0)
    for k, x in enumerate((-6.3, -3.9, -1.5, .9, 3.3)):
        m.box(x, 4.96, 0, .1, .1, 3.4, 'plate_dark', .01)
    m.box(-2.9, 4.86, 1.35, 1.3, .26, .9, 'rust_red', .02); m.box(-2.9, 4.72, 1.43, 1.14, .02, .62, 'glow_screen', 0); m.box(-2.9, 4.715, 2.09, 1.14, .02, .12, 'glow_amber', 0); m.text('CONTRACTS', -2.9, 4.70, 2.15, .10, 'paint_black', .006)  # the contracts board
    # alley to the left
    m.box(-13.2, 3 - FRONT / 2, -.15, 1.2, 24 + FRONT, 13, 'brick', 0)
    for z in (4.6, 8.2, 11.8):
        m.box(-12.55, 3 - FRONT / 2, z, .2, 24 + FRONT, .18, 'wall_dark', .02)
    for y, z in ((-2.4, 2.4), (-1, 5.6), (3, 2.9), (6, 6.2), (1, 9.4)):
        m.box(-12.55, y, z, .12, 1.3, 1.5, 'plate_dark', .02); m.box(-12.5, y, z + .1, .1, 1.1, 1.3, random.choice(('glow_amber', 'glow_violet', 'glow_screen')), 0)
    m.at = Matrix.Translation((-12.2, 0, 0)) @ Matrix.Rotation(pi / 2, 4, 'Z')
    for x, z in ((2.4, 3.4), (4.6, 4.9), (-2.6, 6.9), (4.6, 9.6)):
        ac(m, x, 0, z)
    m.text('HOTEL', -4.65, -.75, 8.0, .8, 'glow_violet', .1, True)
    m.box(-4.65, -.62, 4.4, 1.5, .16, 4.2, 'paint_dark', .04)
    m.at = Matrix()
    pipe(m, [(-12.4, 6.5, 0), (-12.4, 6.5, 12)], .12, 'rust'); pipe(m, [(-12.4, 5.9, 0), (-12.4, 5.9, 7), (-12.4, 2, 7), (-12.4, 2, 12)], .07, 'plate')
    m.box(-11.4, 7.6, -.15, 2.2, 1.3, 1.25, 'rust_teal', .05); m.box(-11.4, 7.6, 1.1, 2.3, 1.4, .1, 'paint_dark', .03, tilt=(rad(-6), 0))
    for k in range(7):
        m.ball((-9.3 + random.uniform(-.8, .8), 7.4 + random.uniform(-.5, .5), .12), (.36, .32, .3), 'paint_black', 10)
    # yard behind the docks: wall, vending machines, noodle bar
    m.box(14.5, 8.2, -.15, 13.6, .5, 9.5, 'brick', 0)
    m.box(14.5, 7.9, 4.2, 13.6, .3, .25, 'plate_dark', .02)
    vending(m, 9.0, 7.35, -.15, 'glow_white', 'H2O'); vending(m, 10.35, 7.35, -.15, 'glow_soft', 'FOOD')
    for x, z in ((8.6, 5.0), (10.6, 5.0), (12.9, 6.4)):
        ac(m, x, 7.7, z, 1.1)
    m.box(16.6, 6.7, -.15, 5.4, 2.4, .2, 'plate_dark', .02); m.box(16.6, 5.75, .05, 5.0, .5, .95, 'rust_red', .03); m.box(16.6, 5.62, 1.0, 5.2, .75, .07, 'plate', .02)
    m.box(16.6, 7.7, .05, 5.2, .2, 3.0, 'wall_dark', 0); m.box(16.6, 7.55, 1.5, 4.6, .1, .9, 'glow_soft', 0)
    for k in range(9):
        m.cyl((14.7 + k * .47, 7.3, 1.45), (14.7 + k * .47, 7.3, 1.45 + random.uniform(.2, .42)), .07, random.choice(('rust_teal', 'paint_white', 'rust_red', 'paint_dark')), 10)
    m.box(16.6, 5.6, 2.75, 5.6, 2.8, .1, 'rust_red', .02, tilt=(rad(9), 0))
    for k in range(8):
        m.box(14.2 + k * .69, 4.22, 2.12, .62, .03, .42, 'cloth_trim' if k % 2 else 'cloth_sofa', .005)
    m.box(16.6, 5.5, 3.3, 4.2, .16, 1.15, 'paint_dark', .04); m.text('NOODLES', 15.7, 5.4, 3.9, .40, 'glow_flick', .08); m.text('ALL NIGHT', 17.75, 5.4, 3.9, .19, 'glow_cyan', .05)
    for k in range(4):
        m.cyl((14.9 + k * 1.1, 4.95, -.15), (14.9 + k * 1.1, 4.95, .5), .04, 'paint_steel', 8); m.cyl((14.9 + k * 1.1, 4.95, .5), (14.9 + k * 1.1, 4.95, .58), .2, 'rust_red', 16, bevel=.02)
    for x in (14.4, 16.6, 18.8):
        m.cyl((x, 4.6, 2.6), (x, 4.6, 2.72), .02, 'paint_black', 5); m.ball((x, 4.6, 2.38), (.2, .2, .25), 'glow_red', 14)
    m.box(12.9, 7.75, 1.1, 1.2, .1, 2.7, 'paint_dark', .03); m.text('PORT', 12.9, 7.66, 3.45, .5, 'glow_amber', .06, True)
    # street furniture
    for x in (-9.6, 13.2):
        y = -4.8 - FRONT; m.cyl((x, y, -.05), (x, y, 6.2), .08, 'plate_dark', 10); m.box(x, y - .6, 6.1, .22, 1.5, .1, 'plate_dark', .02); m.box(x, y - .9, 6.05, .16, .8, .05, 'glow_cool', 0)
        m.box(x, y, 0, .34, .34, .9, 'rust_yellow', .03)
    for x, y in ((-3, -7.5 - FRONT), (6.6, -7.2 - FRONT)):
        m.cyl((x, y, -.155), (x, y, -.14), .42, 'plate_dark', 28)
    for x in (-11.8, -11.0, 18.3, 19.2):
        m.box(x, -3.7 - FRONT, -.04, .7, .16, .95, 'wall', .03, rot=random.uniform(-.1, .1)); m.box(x, -3.79 - FRONT, .5, .7, .02, .16, 'paint_line', 0)
    m.box(-8.6, -3.35 - FRONT, -.04, .55, .5, 1.0, 'corr', .04); m.box(-8.6, -3.35 - FRONT, .96, .6, .55, .06, 'rust_teal', .02)
    return open_top(m.finish('base'), (-6.98, 7.5, -3.3 - FRONT, 4.985), 2.5)


POSTER = lambda i: (i % 8, 0, 1, 2)
SIGN = lambda i: (i % 4 * 2, 2, 2, 1)
LABEL = lambda i: (i % 8, 3, 1, 1)
TAG = lambda i: (i % 4 * 2, 4, 2, 2)
LEAK = lambda i: (i % 4, 6, 1, 2)
GRIME = lambda i: (4 + i % 2 * 2, 6, 2, 2)


def shelf(m, x, y, z, w, d, h, levels, r, face=0):
    """Steel racking full of odds and ends."""
    keep, m.at = m.at, m.at @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(face, 4, 'Z')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * (w / 2 - .02), sy * (d / 2 - .02), 0, .035, .035, h, 'paint_steel', 0)
    for k in range(levels):
        zz = .12 + k * (h - .15) / levels
        m.box(0, 0, zz, w, d, .025, 'paint_dark', 0); q = -w / 2 + .06
        while q < w / 2 - .12:
            ww, hh, kind = r.uniform(.09, .30), r.uniform(.08, (h - .3) / levels * .85), r.random()
            ww = min(ww, w / 2 - q - .03)
            if kind < .6:
                m.box(q + ww / 2, r.uniform(-.03, .03), zz + .025, ww * .92, d * .75, hh, r.choice(('card', 'card', 'rust_teal', 'rust_red', 'paint_dark', 'paint_white', 'rust_yellow')), .006)
            elif kind < .85:
                m.cyl((q + ww / 2, 0, zz + .025), (q + ww / 2, 0, zz + .025 + hh), min(ww * .45, d * .4), r.choice(('rust_red', 'rust_yellow', 'paint_white', 'rust_teal', 'paint_steel')), 10)
            q += ww + .015
    m.at = keep


def pallet(m, x, y, z=0, rot=0):
    keep, m.at = m.at, m.at @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z')
    for k in range(6):
        m.box(0, -.45 + k * .18, .11, 1.1, .12, .022, 'paint_wood', .004)
    for k in (-.5, 0, .5):
        m.box(k, 0, 0, .09, 1.0, .11, 'paint_wood', .004)
    m.at = keep


def bag(m, x, y, z, s, r):
    for v in m.ball((x, y, z + s * .45), (s * .55, s * .5, s * .5), r.choice(('paint_black', 'paint_black', 'paint_dark')), 9):
        v.co += Vector((r.uniform(-.05, .05), r.uniform(-.05, .05), r.uniform(-.03, .03)))
    m.cyl((x, y, z + s * .88), (x, y, z + s * 1.08), .03, 'paint_black', 6, .06)


def dress():
    """Everything small: its own object, so it gets its own share of lightmap."""
    m, r = Mesh(), random.Random(8)
    # ---- garage back wall and ceiling
    for i, (x, z) in enumerate(((-1.18, 1.62), (4.7, 1.7), (-6.4, 1.55))):
        m.decal(*POSTER(i), x, 4.975, z, .56, 1.02)
    for i, x in enumerate((-5.4, -3.2, 3.6)):
        0 and m.decal(*TAG(i), x, 4.99, .95, 1.7, 1.25)
    for i in (0, 1, 2, 3, 4, 9):
        m.decal(*LEAK(i), -6.5 + i * 1.17, 4.988, 2.05, .6, 2.1)
    for x, i in ((-4.85, 0), (4.7, 3)):
        m.decal(*SIGN(i), x, 4.97, 2.32, .9, .42)
    for x, n in ((-6.2, 5), (-2.0, 5), (2.2, 4)):   # ducting under the ceiling, stopping short of the lift
        m.box(x + n * .4, 4.3, 2.96, n * .78, .5, .3, 'plate', .02)
        for k in range(n):
            m.box(x + .3 + k * .85, 4.3, 2.94, .05, .54, .34, 'plate_dark', 0)
    for y in (3.4, 2.4, 1.0, -.6):
        m.cyl((-6.9, y, 3.36), (6.9, y, 3.36), .028, r.choice(('plate', 'rust_red', 'paint_black')), 6)
    m.box(0, 1.9, 3.3, 13.6, .3, .03, 'plate_dark', 0)
    for k in range(7):
        cable(m, (-6.7 + k * .52, 1.8 + r.uniform(-.1, .1), 3.34), (-6.2 + k * .52, 1.9 + r.uniform(-.1, .1), 3.34), .04, .012)
    for x, y, l in ((-6.0, 4.5, .8), (-1.1, 4.6, 1.2), (6.6, 3.7, 1.0), (4.8, 4.6, .7)):
        cable(m, (x, y, 3.3), (x + .5, y + .2, 3.3 - l * .1), l, .014)
    for i, x in enumerate((-6.75,)):
        m.box(x, 4.86, 1.0, .18, .2, .5, 'rust_red', .03); m.cyl((x, 4.86, 1.5), (x, 4.86, 1.58), .03, 'paint_black', 8)
    # tool wall behind the second dock's floor bay
    m.box(3.62, 4.96, 1.32, 1.4, .02, .34, 'plate_dark', .005)
    for k in range(10):
        m.box(3.02 + k * .13, 4.93, 1.36 + r.uniform(0, .05), r.uniform(.018, .05), .02, r.uniform(.12, .24), r.choice(('paint_steel', 'rust_red', 'paint_yellow', 'rust_teal')), .003)
    # left wall: racking between the back wall and a door
    shelf(m, -6.78, 3.75, 0, 1.6, .36, 1.9, 4, r, pi / 2)
    m.decal(*SIGN(1), -6.99, -2.55, 2.1, .9, .42, '+x'); m.decal(*POSTER(7), -6.99, -2.55, 1.2, .5, .95, '+x'); m.decal(*LABEL(1), -6.99, 2.6, 1.6, .3, .3, '+x'); m.decal(*SIGN(3), -6.99, -3.8, 2.1, .9, .42, '+x')
    for i, y in enumerate((-3.8, -9.7, -10.4)):
        m.decal(*POSTER(i + 3), -6.99, y, 1.0 if i == 0 else 1.5, .56, 1.02, '+x')
    for i, y in enumerate((-2.1, -4.2, -9.4, -10.5)):
        m.decal(*LEAK(i), -6.988, y, 2.0, .7, 1.0, '+x')
    # floor: paint, wear and stencils
    for i, (x, y, w) in enumerate(((-4, 1.6, 3.4), (.2, -1.4, 2.6), (5.6, 1.6, 2.6), (-1.0, 3.2, 2.2), (3.2, -2.2, 2.4), (-6, -1.4, 1.8))):
        m.decal(*GRIME(i), x, y, .006, w, w, 'up', 0)
    m.decal(*LABEL(4), 5.9, -.6, .008, .9, .9, 'up', 0); m.decal(*LABEL(4), 5.9, 2.2, .008, .9, .9, 'up', 0)
    for y in (-6.4, -9.2):
        m.decal(*LABEL(4), 6.4, y, .008, .9, .9, 'up', 0)
    for i, (x, y, w) in enumerate(((-4.4, -5.2, 3.2), (-.6, -8.6, 3.0), (6.2, -7.6, 2.4), (-4.8, -10, 2.4), (3.4, -4.6, 2.2))):
        m.decal(*GRIME(i), x, y, .006, w, w, 'up', 0)
    m.decal(*SIGN(2), -2.2, -1.7, .008, 1.1, .46, 'up', 0); m.decal(*SIGN(2), 5.9, -3.2, .008, 1.3, .55, 'up', 0)
    for k in range(-11, 9):
        m.box(5.55, -2.4 + k * .8, 0, .07, .42, .004, 'paint_line', 0)
    # frame and columns
    for x, y in ((-7.1, -11.35), (7.1, -11.35), (7.1, -2.95)):
        m.decal(*LABEL(2), x, y - .2, 1.55, .3, .3); m.decal(*LABEL(5), x, y - .2, 2.0, .26, .26); m.box(x, y - .21, 2.35, .2, .05, .3, 'plate', .01); m.box(x, y - .24, 2.5, .05, .01, .05, 'glow_red', 0)
        for k in range(9):
            for q in (-1, 1):
                m.cyl((x + q * .16, y - .2, 1.2 + k * .25), (x + q * .16, y - .215, 1.2 + k * .25), .016, 'paint_steel', 6)
    for k in range(29):
        m.cyl((-7 + k * .5, -1.7, 3.40), (-7 + k * .5, -1.72, 3.40), .02, 'paint_steel', 6)
    # ---- shopfront edge, left and right of the opening
    m.box(-8.35, -8.1, -.15, .8, .3, 1.35, 'rust_red', .03); m.decal(*LABEL(3), -8.35, -8.25, .8, .4, .4); m.decal(*LABEL(0), -8.35, -8.25, .3, .4, .4)
    # ---- pavement
    for k in range(58):
        m.box(-22 + k * .9, -5.02 - FRONT, -.04, .5, .24, .012, 'paint_line', .004)
    for x in (-13.5, -6.2, 2.4, 9.6, 16.0):
        m.box(x, -4.55 - FRONT, -.045, .9, .42, .012, 'paint_dark', 0)
        for k in range(8):
            m.box(x - .38 + k * .11, -4.55 - FRONT, -.034, .05, .36, .012, 'plate', 0)
    for i, x in enumerate((-12, -4.6, 4.4, 11.5, 18.6)):
        m.decal(*GRIME(i), x, -4.1 - FRONT, -.035, 2.2, 2.0, 'up', 0)
    for x in (8.6, 9.7, 10.8, 11.9):
        y = -3.45 - FRONT; m.cyl((x, y, -.04), (x, y, .72), .07, 'rust_yellow', 12); m.cyl((x, y, .52), (x, y, .60), .073, 'paint_black', 12); m.ball((x, y, .72), .07, 'rust_yellow', 10)
    y = -4.5 - FRONT; m.cyl((-10.6, y, -.04), (-10.6, y, .5), .11, 'rust_red', 12); m.ball((-10.6, y, .52), .13, 'rust_red', 12); m.cyl((-10.78, y, .32), (-10.42, y, .32), .05, 'rust_red', 10)
    for x, y in ((-8.7, -3.35), (-9.3, -3.6), (-9.0, -3.0), (19.6, -3.4 - FRONT), (20.1, -3.3 - FRONT)):
        bag(m, x, y, -.05, r.uniform(.5, .75), r)
    for _ in range(46):  # litter
        x, y = r.uniform(-15, 22), r.choice((r.uniform(-5.1, -3.2), r.uniform(-6.3, -5.5)))
        m.box(x, y - FRONT, -.035 if y > -5.2 else -.148, r.uniform(.05, .16), r.uniform(.04, .12), .012, r.choice(('card', 'paint_white', 'paint_accent', 'rust_teal')), 0, rot=r.uniform(0, 3))
    m.at = Matrix.Translation((-13.9 + 3.2, -3.5 - FRONT, -.04))  # newspaper and noodle-cup machines
    for k, c in enumerate(('rust_teal', 'rust_red', 'rust_yellow')):
        m.box(-1.9 + k * .62, 0, 0, .55, .45, 1.15, c, .03); m.box(-1.9 + k * .62, -.23, .55, .42, .02, .42, 'paint_glass', 0); m.decal(*LABEL(k), -1.9 + k * .62, -.24, .32, .26, .26)
    m.at = Matrix()
    # ---- alley
    for i, (y, z) in enumerate(((-3.0, 1.2), (-1.8, 1.3), (1.9, 1.25), (4.4, 1.4))):
        m.decal(*POSTER(i + 2), -12.6, y, z, .7, 1.2, '+x')
    for i in range(10):
        m.decal(*LEAK(i), -12.59, -6 + i * 1.8, r.uniform(4, 9), 1.1, 3.4, '+x')
    for y, z in ((-2.55, 4.7), (3.0, 8.3), (5.2, 4.7)):  # balconies with washing
        m.box(-12.05, y, z, 1.0, 2.6, .08, 'plate_dark', .01)
        for k in range(14):
            m.cyl((-11.56, y - 1.28 + k * .197, z), (-11.56, y - 1.28 + k * .197, z + .9), .013, 'plate_dark', 5)
        m.cyl((-11.56, y - 1.3, z + .9), (-11.56, y + 1.3, z + .9), .024, 'plate', 6); m.cyl((-11.4, y - 1.4, z + 1.9), (-11.4, y + 1.4, z + 1.9), .008, 'paint_white', 5)
        for k in range(0):
            m.box(-11.4, y - 1.1 + k * .42, z + 1.9 - r.uniform(.5, .9), .015, .32, r.uniform(.5, .85), r.choice(('cloth_red', 'cloth_blue', 'cloth_pale', 'cloth_trim')), 0)
        shelf(m, -12.3, y + .7, z + .08, .8, .3, .9, 2, r, pi / 2)
    pallet(m, -8.6, 6.0); pallet(m, -8.6, 6.0, .14, .1); pallet(m, -8.55, 6.05, .28, -.06); m.box(-8.6, 6.0, .42, .7, .6, .5, 'card', .01, rot=.2)
    for y in (3.4, 4.2):
        m.cyl((-11.9, y, -.15), (-11.9, y, .75), .28, r.choice(('rust_teal', 'rust_red')), 20, bevel=.02); m.cyl((-11.9, y, .1), (-11.9, y, .16), .295, 'plate_dark', 20); m.cyl((-11.9, y, .45), (-11.9, y, .51), .295, 'plate_dark', 20)
    m.box(-7.6, 4.4, .4, .3, 1.0, 1.5, 'plate', .02); m.decal(*LABEL(1), -7.76, 4.4, 1.3, .4, .4, '-x')
    # ---- yard wall and noodle bar
    for i, (x, z) in enumerate(((20.2, 1.5), (20.95, 1.5))):
        m.decal(*POSTER(i + 1), x, 7.94, z, .62, 1.15)
    0 and m.decal(*TAG(1), 11.7, 7.93, 3.3, 2.6, 1.7)
    for i in range(9):
        m.decal(*LEAK(i + 1), 8.4 + i * 1.5, 7.93, r.uniform(5.2, 7.6), 1.1, 3.0)
    for x in (8.2, 13.9, 20.6):
        m.cyl((x, 7.85, -.1), (x, 7.85, 9.2), .07, 'rust', 8)
        for z in (1.5, 4.0, 6.5):
            m.cyl((x, 7.85, z), (x, 7.85, z + .1), .1, 'plate_dark', 8)
    for x, z in ((9.6, 6.4), (11.8, 6.6), (17.5, 6.2), (19.6, 6.4)):  # windows over the yard
        m.box(x, 7.92, z, 1.2, .1, 1.5, 'plate_dark', .02); m.box(x, 7.86, z + .1, 1.0, .02, 1.3, r.choice(('glow_screen', 'paint_glass', 'paint_glass')), 0); m.box(x, 7.84, z + .1, .04, .03, 1.3, 'plate_dark', 0); m.box(x, 7.78, z - .08, 1.3, .3, .06, 'wall', .01)
        for k in range(8):
            m.cyl((x - .5 + k * .143, 7.68, z), (x - .5 + k * .143, 7.68, z + .7), .012, 'plate', 5)
    for k in range(4):  # counter: bowls, bottles, napkins, menu boards
        x = 14.9 + k * 1.1
        m.cyl((x + .15, 5.55, 1.07), (x + .15, 5.55, 1.14), .06, 'rust_red', 14, .1); m.cyl((x - .25, 5.7, 1.07), (x - .25, 5.7, 1.25), .03, r.choice(('rust_teal', 'paint_black', 'rust_red')), 8); m.box(x - .05, 5.75, 1.07, .1, .1, .1, 'paint_steel', .005)
    for k in range(6):
        m.decal(*LABEL(k), 14.7 + k * .76, 7.49, 2.75, .5, .5)
    m.box(16.6, 7.32, 1.41, 4.7, .3, .035, 'paint_wood', .005)
    m.cyl((15.3, 6.9, 1.0), (15.3, 6.9, 1.35), .22, 'paint_steel', 18); m.cyl((16.1, 6.9, 1.0), (16.1, 6.9, 1.25), .26, 'paint_steel', 18); m.box(16.6, 6.95, .05, 4.6, .6, .95, 'plate', .02)
    m.cyl((18.6, 7.0, 2.9), (18.6, 7.0, 5.0), .16, 'plate', 12); m.box(17.6, 7.0, 2.4, 2.2, .8, .4, 'plate', .04)
    for y in (4.3, 3.9):
        m.box(20.0, y + 1.6, -.15, .5, .34, .95, 'plate_dark', .02)
    shelf(m, 12.9, 6.2, -.1, 1.3, .4, 1.3, 3, r); cabinet(m, 11.45, 7.45, -.1, 'rust_red', 'band_c'); cabinet(m, 12.25, 7.45, -.1, 'rust_teal', 'band_b')
    for k in range(3):
        m.box(20.9, 5.0 + k * .02, -.1 + k * .36, .6, .45, .34, r.choice(('rust_red', 'rust_teal')), .02)
    # traffic cones, dock kit
    for x, y in ((14.3, -3.5 - FRONT), (14.3, 4.7), (7.6, -3.0)):
        m.box(x, y, -.004, .34, .34, .03, 'paint_black', .01); m.cyl((x, y, .02), (x, y, .52), .13, 'cloth_trim', 14, .025); m.cyl((x, y, .24), (x, y, .33), .086, 'paint_white', 14, .064)
    for y in (2.0, 4.8, -.8, -6.4, -9.2):
        m.box(7.5, y, 0, .12, .5, .34, 'paint_black', .03)
    for n, y in enumerate(DOCKS):  # the dock's number, painted on the ground
        m.at = Matrix.Translation((11.6, y, .012)) @ Matrix.Rotation(-pi / 2, 4, 'X'); m.text(str(n + 1), 0, 0, 0, 1.7, 'paint_road', .003, bold=.035)
    m.at = Matrix()
    for i, (x, y) in enumerate(((9.5, .8), (11.8, 3.4), (9.2, -2.0), (13, -.2), (9.6, -5.4), (12.4, -7.6), (9.3, -9.8))):
        m.decal(*GRIME(i), x, y, .003, 2.8, 2.4, 'up', 0)
    return open_top(m.finish('dress'), (-6.98, 7.5, -3.3 - FRONT, 4.985), 2.5)


def lift():
    """The lift in the back wall and the landing deck it serves. Places must match LIFT, PADS and DECK in src/layout.js."""
    m = Mesh()  # deck: origin on the roof below; its top is at .7, clear of the parapet
    x0, x1, y0, y1, top, wa, wb = 4.3, 12.2, -1.25, 3.3, .7, 5.21, 6.93
    for i in range(6):  # floor panels with a gap between
        w = (x1 - x0) / 6
        for y, d in ((-.56, 1.34), (1.68, 3.1)):
            m.box(x0 + w * (i + .5), y, top - .07, w - .02, d, .07, 'plate_dark' if (i + (y > 0)) % 2 else 'plate', .008)
    m.box((x0 + x1) / 2, (y0 + y1) / 2, top - .12, x1 - x0 - .06, y1 - y0 - .06, .05, 'paint_dark', .01)
    m.box((wa + wb) / 2, 3.82, top - .07, wb - wa, 1.05, .07, 'plate', .008); m.box((wa + wb) / 2, 3.82, top - .2, wb - wa, 1.05, .13, 'rust_yellow', .02)  # gangway from the lift
    for y in (y0 + .05, y1 - .05):
        m.box((x0 + x1) / 2, y, top - .32, x1 - x0, .1, .28, 'rust_yellow', .02)
    for x in (x0 + .05, x1 - .05):
        m.box(x, (y0 + y1) / 2, top - .3, .1, y1 - y0, .3, 'rust_yellow', .02)
    m.box((x0 + x1) / 2, y0 - .012, top - .20, x1 - x0 - .3, .02, .05, 'glow_cyan', 0)
    for y in (-.95, 1.0, 2.95):  # beams, legs on the roof, and braces from the side wall out under the overhang
        m.box(9.75, y, top - .42, 4.7, .16, .28, 'plate_dark', .02)
        for x in (4.8, 6.6):
            m.cyl((x, y, 0), (x, y, top - .1), .07, 'paint_steel', 12); m.cyl((x, y, 0), (x, y, .04), .14, 'plate', 12)
        m.cyl((7.4, y, -1.7), (11.2, y, top - .36), .07, 'rust_yellow', 12); m.box(7.36, y, -1.9, .1, .3, .4, 'plate_dark', .02)
    for k, x in enumerate((6.55, 10.45)):  # landing marks, centred under each drone
        y = .55
        m.lathe([(1.16, .001), (1.16, .012), (1.24, .012), (1.24, .001)], 'paint_line', 48, c=Vector((x, y, top)))
        m.lathe([(1.30, .001), (1.30, .014), (1.33, .014), (1.33, .001)], 'glow_amber', 48, c=Vector((x, y, top)))
        for q in (-1, 1):
            m.box(x, y + q * .28, top, .74, .09, .012, 'paint_line', 0)
        m.box(x, y, top, .09, .48, .012, 'paint_line', 0)
        m.box(x, y0 + .02, top - .3, 1.3, .1, .36, 'paint_dark', .02); m.text(f'PAD {k + 1}', x, y0 - .04, top - .12, .22, 'glow_white', .02)
        for a in range(8):
            t = a * pi / 4 + pi / 8; m.cyl((x + cos(t) * 1.45, y + sin(t) * 1.45, top), (x + cos(t) * 1.45, y + sin(t) * 1.45, top + .05), .045, 'glow_cyan' if a % 2 else 'glow_white', 12)
    # rail all round, open where the gangway comes in
    def rail(a, b):
        n = max(1, round((Vector(b) - Vector(a)).length / 1.1))
        for i in range(n + 1):
            p = Vector(a).lerp(Vector(b), i / n); m.cyl((*p, top), (*p, top + 1.02), .024, 'paint_steel', 10); m.box(p.x, p.y, top, .1, .1, .03, 'plate', .01)
        for z in (.36, .7, 1.02):
            m.cyl((*a, top + z), (*b, top + z), .026 if z > 1 else .014, 'rust_yellow' if z > 1 else 'paint_steel', 10)
    f, bk, l, rr, wa, wb = y0 + .06, y1 - .06, x0 + .06, x1 - .06, wa + .04, wb - .04
    rail((l, f), (rr, f)); rail((rr, f), (rr, bk)); rail((rr, bk), (wb, bk)); rail((wb, bk), (wb, 4.3)); rail((wa, 4.3), (wa, bk)); rail((wa, bk), (l, bk)); rail((l, bk), (l, f))
    m.box(8.5, -.95, top, .5, .34, 1.15, 'paint_body', .06, segs=2); m.box(8.5, -1.13, top + .62, .34, .02, .34, 'glow_screen', 0); m.box(8.5, -1.13, top + .3, .3, .02, .05, 'glow_amber', 0)  # charger between the pads
    for q in (-1, 1):
        m.cyl((8.5 + q * .2, -.95, top + .9), (8.5 + q * .32, -.83, top + .5), .025, 'paint_black', 8)
    m.finish('deck')

    # The shaft, all in plan coordinates: its front is at y 4.42, its back at 5.72. One piece per floor, then a top
    a, b, c, d = 5.25, 6.89, 4.42, 5.72; mx, my, w, deep = (a + b) / 2, (c + d) / 2, b - a, d - c

    def frame(m, high):
        for x in (a, b):
            m.box(x, c, 0, .09, .09, high, 'plate', .012); m.box(x, d, 0, .09, .09, high, 'plate_dark', 0)
            m.box(x, 5.2, 0, .05, 1.0, high, 'wall_dark', 0); m.box(x, c - .048, 0, .03, .012, high, 'glow_cyan', 0)
            m.box(x + (.04 if x < 6 else -.04), my, 0, .05, .10, high, 'paint_steel', 0)  # guide rails
        m.box(mx, d, 0, w, .06, high, 'wall_dark', 0)
        for x in (-.3, .3):
            m.box(mx + x, d - .035, 0, .02, .012, high, 'glow_cool', 0)

    def door(m, z):
        m.box(mx, c - .01, z + 2.16, w + .09, .12, .32, 'rust_yellow', .02); m.text('LIFT', mx, c - .075, z + 2.32, .19, 'paint_black', .012)
        m.box(mx, c, z - .05, w - .09, .1, .05, 'plate', .01)
    m = Mesh(); frame(m, 3.7); door(m, 0)
    m.box(mx, c + .01, 3.34, w, .07, .36, 'plate_dark', .012); m.box(mx, c - .03, 3.5, w - .2, .015, .04, 'glow_amber', 0)  # hides the edge of the floor above
    m.box(b + .0, c - .06, 1.0, .10, .04, .26, 'paint_dark', .01); m.box(b, c - .084, 1.12, .05, .012, .08, 'glow_amber', 0)
    m.finish('shaft')
    m = Mesh(); frame(m, .8)  # where it ends if it doesn't reach the roof
    m.box(mx, c + .01, 0, w, .07, .8, 'plate_dark', .012); m.box(mx, my, .8, w + .24, deep + .24, .12, 'plate_dark', .04); m.box(mx, my, .92, .7, .6, .24, 'paint_dark', .06, segs=2)
    m.finish('shaft_cap')
    m = Mesh(); frame(m, 3.5); door(m, .7); m.box(mx, c + .01, 0, w, .07, .64, 'plate_dark', .012)
    for x in (a, b):
        m.box(x, 4.6, 0, .05, .4, 3.5, 'wall_dark', 0)
    m.box(mx, my, 3.5, w + .24, deep + .24, .16, 'plate_dark', .05); m.box(mx, my, 3.66, .7, .6, .28, 'paint_dark', .06, segs=2)
    m.cyl((b - .1, c + .1, 3.6), (b - .1, c + .1, 4.5), .02, 'paint_steel', 8); m.ball((b - .1, c + .1, 4.5), .05, 'glow_red', 10)
    m.finish('shaft_top')

    m = Mesh()  # cabin: origin in the middle of its floor
    m.box(0, 0, -.06, 1.44, 1.14, .06, 'plate', .012); m.box(0, 0, 0, 1.24, .94, .006, 'rust_yellow', 0); m.box(0, 0, .002, 1.16, .86, .008, 'plate_dark', 0)
    m.box(0, 0, 2.12, 1.44, 1.14, .08, 'paint_dark', .02); m.box(0, 0, 2.105, 1.0, .6, .016, 'glow_white', 0)
    m.box(0, .55, 0, 1.40, .03, 2.12, 'paint_steel', .008); m.box(0, .52, 1.0, 1.24, .03, .05, 'rust_yellow', .012)
    for x in (-.69, .69):
        for y in (-.54, .54):
            m.box(x, y, 0, .05, .05, 2.14, 'paint_steel', .01)
        m.box(x, 0, 0, .04, 1.08, .3, 'paint_dark', .01); m.box(x, 0, 1.0, .045, 1.06, .05, 'rust_yellow', .012)
    m.box(.66, -.36, 1.15, .02, .2, .34, 'paint_dark', .01); m.box(.648, -.36, 1.3, .012, .14, .12, 'glow_screen', 0)
    m.finish('cabin')

    m = Mesh()  # gate: folds up under the header. Origin at its top
    for x in (-.72, .72):
        m.box(x, 0, -2.14, .05, .03, 2.14, 'paint_steel', 0)
    for z in (0, 1.02, 2.08):
        m.box(0, 0, z - 2.14, 1.44, .03, .06, 'rust_yellow' if z == 1.02 else 'paint_steel', 0)
    for k in range(1, 10):
        m.box(-.72 + k * 1.44 / 10, 0, -2.1, .014, .014, 2.04, 'paint_steel', 0)
    m.finish('gate')


def car():
    m = Mesh()
    b = Hull([(-2.36, .5, .52, .84), (-2.12, .82, .36, 1.0), (-1.3, .93, .31, 1.05), (-.2, .94, .30, 1.0), (.9, .92, .30, .90), (1.7, .86, .31, .77), (2.2, .68, .35, .65), (2.40, .34, .42, .56)], 3.2)
    b.solid(m, 'paint_body')
    c = Hull([(-1.95, .15, .84, .98), (-1.45, .55, .84, 1.22), (-.6, .71, .84, 1.44), (.2, .70, .82, 1.40), (.9, .58, .76, 1.12), (1.45, .22, .70, .84)], 2.5)
    c.solid(m, 'paint_glass', 36)
    c.skin(m, 'paint_body', -1.7, .05, 1.40, off=.008)
    b.skin(m, 'glow_cool', 1.95, 2.39, .53, .575); b.skin(m, 'glow_red', -2.34, -1.9, .76, .82); b.skin(m, 'paint_accent', -1.85, 1.9, .47, .52); b.skin(m, 'paint_dark', -2.0, 2.1, .33, .42)
    for s in (-1, 1):
        for x in (-1.35, 1.45):
            m.cyl((x, s * .66, .2), (x, s * .66, .55), .34, 'paint_dark', 28, bevel=.05); m.cyl((x, s * .66, .17), (x, s * .66, .2), .26, 'glow_thrust', 24)
        m.box(-.55, s * .925, .80, .16, .03, .03, 'paint_steel', .006); m.ball((.72, s * .90, 1.0), (.10, .07, .05), 'paint_body', 14)
    m.finish('car')
    m = Mesh()  # umbrella, grip at the origin
    m.cyl((0, 0, -.1), (0, 0, .95), .009, 'glow_cyan', 8)
    for k in range(8):
        a, b = k * pi / 4, (k + 1) * pi / 4
        P = lambda t, q: (cos(t) * .56 * q, sin(t) * .56 * q, .95 - q * q * .22)
        for q in (0, .5):
            vs = [m.bm.verts.new(P(t, p)) for t, p in (((a, .5), (b, .5), (b, 1), (a, 1)) if q else ((a, .02), (b, .02), (b, .5), (a, .5)))]
            m.bm.faces.new(vs).material_index = MAT_INDEX['paint_glass']
            m.bm.faces.new([m.bm.verts.new(v.co - Vector((0, 0, .004))) for v in vs][::-1]).material_index = MAT_INDEX['paint_black']
        m.cyl(P(a, .02), P(a, 1), .005, 'paint_steel', 4)
    m.finish('umbrella')
    m = Mesh()  # monorail train, nose +x
    m.loft([[(x, cos(t) * w, 1.25 + sin(t) * h) for t in (2 * pi * i / 20 for i in range(20))] for x, w, h in ((-11, .15, .2), (-10.4, .9, .95), (-9, 1.2, 1.25), (9, 1.2, 1.25), (10.4, .9, .95), (11, .15, .2))], 'paint_white')
    for q in (-1, 1):
        m.box(0, q * 1.2, 1.45, 17.5, .05, .55, 'glow_soft', 0); m.box(0, q * 1.215, .95, 18, .04, .14, 'band_b', 0); m.box(0, q * 1.205, .8, 18, .04, .14, 'band_c', 0)
        for k in range(17):
            m.box(-8 + k, q * 1.22, 1.42, .12, .05, .62, 'paint_white', 0)
    m.finish('monorail')


# ---------------------------------------------------------------- upper floors
def slab(m, z, h, d=7.1, w=14.6, mat='wall_dark', holes=(CREW,)):
    """A floor right across the building, open round the lifts."""
    pierced(m, (-w / 2, w / 2, 1.75 - d / 2 - FRONT, 1.75 + d / 2), z, h, mat, [(q[0], q[1], q[2], 9) if q == CREW else q for q in holes])


def shell(m, name, back='wall_dark', floor='plate_dark'):
    """One 4.66 x 6.3 x 3.45 room, origin at the middle of its floor's front edge."""
    m.box(0, 2.975, 0, 4.66, 5.95, .06, floor, 0)
    m.box(-.895, 6.125, 0, 2.87, .35, .06, floor, 0)
    m.box(-.895, 6.24, .06, 2.87, .12, .94, back, 0); m.box(-.895, 6.24, 1.0, 2.87, .12, 2.35, back, 0)  # up to the lift, or the riser. In two parts: the front row does without the upper one, see low() in src/stage.js
    for s in (-1, 1):
        y = 0 if s > 0 and name == 'office' else 1.15  # a way through along the front, except where the building ends. Must match WAY in src/layout.js
        m.box(s * 2.29, 3.15 + y / 2, .06, .08, 6.3 - y, 1.0, 'paint_white', 0); m.box(s * 2.29, 3.15 + y / 2, 1.06, .1, 6.3 - y, .04, 'plate', .01); m.box(s * 2.27, .06, .06, .14, .12, 1.06, 'plate', .02)
        if y:
            m.box(s * 2.27, y + .03, .06, .14, .1, 1.06, 'plate', .02)
    for x in (-2.2, 1.15):
        m.cyl((x, .1, .06), (x, .1, 1.02), .025, 'paint_steel', 10)  # rail along the open front, with a way out to the corridor
    m.box(-.525, .1, 1.02, 3.45, .06, .04, 'paint_steel', .015)
    q = random.Random(len(back) * 7 + m.seed)
    for i in range(3):
        m.decal(*LEAK(q.randrange(4)), -1.7 + i * .9, 6.18, 2.3, .8, 2.0)
    m.decal(*GRIME(0), -.8, 2.2, .066, 2.6, 2.6, 'up', 0); m.decal(*GRIME(1), 1.1, 3.6, .066, 2.2, 2.2, 'up', 0); m.decal(*SIGN(q.randrange(4)), -1.2, 6.17, 3.27, .8, .36)
    for k in range(5):
        m.box(-2.0 + k * 1.0, .0, .02, .5, .01, .05, 'paint_line', 0)


def lamp(m, x, y, mat='glow_white', w=1.4):
    m.box(x, y, 3.12, w, .16, .06, 'paint_dark', .01); m.box(x, y, 3.09, w - .1, .09, .03, mat, 0)


def clutter(m, name):
    r = random.Random(sum(map(ord, name)))
    if name in ('empty', 'workshop'):
        shelf(m, -2.0 if name != 'workshop' else 2.0, 4.9 if name == 'empty' else 1.95, .06, 1.2, .36, 1.9, 4, r, pi / 2)
    if name in ('workshop', 'empty', 'dispatch', 'lounge'):
        for _ in range(9):
            x, y = r.uniform(-1.9, 1.9), r.uniform(.5, 2.4); m.box(x, y, .06, r.uniform(.05, .14), r.uniform(.04, .1), .01, r.choice(('card', 'paint_white', 'rust_teal')), 0, rot=r.uniform(0, 3))
    if name == 'workshop':
        for k in range(3):
            tyre(m, -1.1, 1.8, .36 + k * .22, .3, .5) if k == 0 else m.cyl((1.7, 2.4, .06 + k * .2), (1.7, 2.4, .24 + k * .2), .3, 'paint_black', 22, bevel=.03)
        m.box(-1.0, 5.4, .93, .4, .3, .22, 'plate_dark', .02); m.cyl((.6, 5.4, .93), (.6, 5.4, 1.2), .05, 'paint_steel', 10); m.box(.9, 5.5, .93, .5, .3, .3, 'paint_dark', .02); m.box(.9, 5.34, .97, .42, .01, .22, 'glow_screen', 0)
    if name == 'dispatch':
        for x in (-1.2, .3, 1.25):
            m.box(x, 3.2, .84, .34, .13, .02, 'paint_black', .004); m.cyl((x + .27, 3.25, .84), (x + .27, 3.25, .94), .035, r.choice(('paint_white', 'rust_red')), 10); m.box(x - .25, 3.15, .84, .16, .2, .012, 'paint_white', 0, rot=.2)
        shelf(m, 1.95, 1.95, .06, 1.2, .34, 1.5, 3, r, pi / 2)
    if name == 'server':
        for k in range(10):
            cable(m, (r.uniform(-1.9, 1.9), 2.6, .08), (r.uniform(-1.9, 1.9), 2.0, .08), -.01, .016)
        m.box(1.7, 1.1, .06, .6, .5, .8, 'plate_dark', .02); m.box(1.7, .9, .9, .5, .03, .34, 'glow_screen', 0, tilt=(rad(-12), 0))
    if name in ('lounge', 'empty', 'dispatch'):
        ribbon(m, [(-2.3, 2.9), (.5, 2.9)], 6.172, .03)
    if name == 'lounge':
        cabinet(m, .34, 5.75, .06, 'band_a', 'band_c')
        for x, c in ((-1.3, 'cloth_blue'), (-.2, 'cloth_trim')):
            m.puff((x, 4.76, .72), (.20, .10, .18), c, .55)
        m.box(-.35, 3.2, .06, 2.6, 1.7, .012, 'cloth_blue', 0); m.box(-.35, 3.2, .062, 2.3, 1.4, .013, 'cloth_red', 0)
        shelf(m, -2.0, 2.0, .06, 1.2, .3, 1.4, 3, r, pi / 2)


def rooms():
    out = []

    def room(name, f, **k):
        m = Mesh(); m.seed = len(out); shell(m, name, **k); f(m); clutter(m, name); out.append(open_top(m.finish('room_' + name), (-2.4, 2.4, -.2, 6.05), 2.5))

    def empty(m):
        for x, y, s in ((-1.4, 5.2, .8), (-.6, 5.4, .6), (1.5, 5, .9), (1.5, 4.95, .5)):
            m.box(x, y, .06 if s != .5 else .96, s, s * .8, s, 'card', .01, rot=random.uniform(-.3, .3))
        m.cyl((0, 2.6, 2.5), (0, 2.6, 3.35), .012, 'paint_black', 5); m.ball((0, 2.6, 2.42), .09, 'glow_white', 12)
        m.box(.9, 3, .06, 1.6, .5, .05, 'wall', .01, rot=.4); m.cyl((-1.8, 3.2, .06), (-1.8, 3.2, .5), .18, 'paint_white', 14)

    def server(m):
        for y in (3.1, 5.1):
            for x in (-1.6, -.8, 0, .8, 1.6):
                m.box(x, y, .06, .72, .9, 2.35, 'paint_dark', .02)
                for k in range(11):
                    m.box(x, y - .455, .25 + k * .19, .62, .012, .14, 'plate_dark', 0)
                    for q in range(5):
                        if random.random() < .7:
                            m.box(x - .24 + q * .075, y - .465, .3 + k * .19, .03, .008, .03, random.choice(('glow_cyan', 'glow_cyan', 'glow_green', 'glow_violet', 'glow_pink')), 0)
        for k in range(8):
            cable(m, (-1.7 + k * .48, 3.1, 2.41), (-1.7 + k * .48 + random.uniform(-.2, .2), 5.1, 2.41), -.25, .02)
        lamp(m, 0, 1.6, 'glow_violet', 2.6)

    def lounge(m):
        m.puff((-.5, 4.62, .22), (1.32, .48, .17), 'cloth_sofa', .3, 32)
        for k in (-1, 0, 1):
            m.puff((-.5 + k * .74, 4.55, .44), (.38, .42, .12), 'cloth_sofa', .5); m.puff((-.5 + k * .74, 4.98, .74), (.38, .16, .30), 'cloth_sofa', .5)
        for x in (-1.75, .75):
            m.puff((x, 4.62, .42), (.17, .50, .32), 'cloth_sofa', .5)
        m.box(-.5, 2.75, .3, 1.3, .7, .06, 'plate', .02); m.box(-.5, 2.75, .06, .3, .3, .25, 'paint_dark', .01)  # room to walk between it and the sofa
        for x in (-.8, -.4, -.1):
            m.cyl((x, 2.75, .36), (x, 2.75, .48), .04, 'paint_white', 10)
        crt(m, -1.1, 5.85, 1.2, 1.0, 'paint_wood')
        vending(m, 1.55, 5.5, .06, 'glow_soft', 'COFFEE'); m.text('BREAK ROOM', -.65, 6.12, 2.85, .24, 'glow_pink')
        m.cyl((1.6, 2.2, .06), (1.6, 2.2, .5), .22, 'wall', 16, .28)
        for k in range(16):  # arching leaves
            a, out, up, w = k * 2.4, random.uniform(.25, .55), random.uniform(.5, 1.0), random.uniform(.05, .08)
            C, D = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0))
            mid = lambda t: Vector((1.6, 2.2, .46)) + C * out * t + Vector((0, 0, up * (1.7 * t - t * t)))
            m.loft([[mid(t) + D * q * (.012 + w * sin(pi * t ** .8)) + Vector((0, 0, h)) for q, h in ((-1, .012), (0, 0), (1, .012), (0, -.006))] for t in (i / 8 * .99 for i in range(9))], 'paint_leaf')
        lamp(m, 0, 2.6, 'glow_amber')

    def workshop(m):
        m.box(0, 5.5, .85, 3.8, .8, .08, 'plate', .02)
        for x in (-1.75, 1.75):
            m.box(x, 5.5, .06, .1, .7, .8, 'plate_dark', .01)
        m.box(-1, 5.5, .06, 1.1, .7, .75, 'rust_red', .02)
        for k in range(9):
            m.box(-1.7 + k * .26, 6.14, 1.5 + (k % 3) * .22, .05, .04, random.uniform(.2, .45), random.choice(('paint_steel', 'rust_red', 'paint_yellow')), .005)
        m.box(.2, 3.1, .5, 2.2, .75, .28, 'paint_body', .1, segs=2); m.box(-.1, 3.1, .75, .8, .4, .2, 'paint_accent', .05)
        for x in (-.9, 1.3):
            m.cyl((x, 2.8, .4), (x, 3.4, .4), .3, 'paint_dark', 22, bevel=.03); m.cyl((x, 2.78, .4), (x, 2.8, .4), .2, 'glow_cyan', 20)
        for x in (-.6, 1.0):
            m.box(x, 3.1, .06, .16, .5, .45, 'rust_yellow', .02)
        m.box(-1.8, 2.2, .06, .5, .6, 1.3, 'rust_teal', .03)
        for z in (.4, .7, 1.0):
            m.box(-1.54, 2.2, z, .02, .5, .04, 'paint_steel', 0)
        lamp(m, 0, 3.1, 'glow_cool', 2.2)

    def dispatch(m):
        m.box(0, 3.4, .78, 3.2, .9, .06, 'plate_dark', .02)
        for x in (-1.45, 1.45):
            m.box(x, 3.4, .06, .08, .8, .72, 'plate', .01)
        for x, r in ((-1.0, .3), (0, 0), (1.0, -.3)):
            m.box(x, 3.65, 1.0, .85, .05, .5, 'paint_dark', .015, rot=r); m.box(x + sin(r) * .03, 3.615, 1.03, .79, .02, .44, 'glow_screen', 0, rot=r)
        m.box(-.89, 6.13, 1.0, 2.66, .06, 1.75, 'paint_dark', .02); m.box(-.89, 6.09, 1.06, 2.52, .02, 1.63, 'glow_screen', 0)
        for k in range(16):
            x, z = random.uniform(-1.85, .1), random.uniform(1.2, 2.55)
            m.box(x, 6.07, z, random.uniform(.05, .6), .012, .02, random.choice(('glow_pink', 'glow_amber', 'glow_cyan')), 0)
            m.box(x, 6.07, z - .03, .07, .012, .08, 'glow_white', 0)
        m.cyl((0, 2.55, .06), (0, 2.55, .5), .04, 'paint_steel', 8); m.box(0, 2.55, .5, .5, .5, .1, 'paint_dark', .04); m.box(0, 2.32, .6, .46, .08, .6, 'paint_dark', .04)
        lamp(m, 0, 1.6, 'glow_cyan')

    def office(m):
        # three standing desks facing the street, so faces show. Places must match OFFICE in src/layout.js
        m.box(-.12, 5.02, .06, 2.24, 1.74, .1, 'plate_dark', .03); m.box(-.12, 4.14, .09, 2.16, .02, .03, 'glow_cyan', 0)
        for x, y, w, boss in ((.1, 4.5, 1.7, 1), (-1.45, 3.1, 1.15, 0), (-1.45, 1.35, 1.15, 0), (.35, 2.0, 1.15, 0)):
            z = .16 if boss else .06
            m.box(x, y, z + .98, w, .62, .05, 'plate' if boss else 'paint_white', .02, segs=2); m.box(x, y - .02, z + .05, .34, .3, .94, 'paint_dark', .06, segs=2); m.box(x, y, z, w * .6, .5, .05, 'plate_dark', .02)
            m.box(x, y - .315, z + .99, w - .1, .012, .02, 'glow_amber' if boss else 'glow_cyan', 0)
            m.box(x, y + .12, z + 1.03, .44, .15, .014, 'paint_black', .005); m.cyl((x + w * .38, y + .05, z + 1.03), (x + w * .38, y + .05, z + 1.14), .037, random.choice(('paint_white', 'rust_yellow', 'rust_teal')), 14)
            for q in (-1, 1) if boss else (-1,):  # low glass screens, tilted away from the reader
                m.box(x + q * w * .27, y - .2, z + 1.06, w * .36, .018, .26, 'paint_glass', .006, tilt=(rad(14), 0)); m.box(x + q * w * .27, y - .188, z + 1.075, w * .33, .008, .22, 'glow_screen', 0, tilt=(rad(14), 0)); m.cyl((x + q * w * .27, y - .2, z + 1.02), (x + q * w * .27, y - .2, z + 1.1), .02, 'paint_steel', 10)
        m.box(-.8, 6.13, 1.25, 2.5, .06, 1.45, 'paint_dark', .04); m.box(-.8, 6.095, 1.31, 2.36, .02, 1.33, 'glow_screen', 0); m.text('NIGHT SHIFT', -.4, 6.1, 2.86, .22, 'glow_amber')
        cabinet(m, -1.6, 5.75, .06, 'band_a', 'band_d')
        for k, c in enumerate(('rust_yellow', 'paint_steel', 'rust_teal')):  # trophies on the cabinet
            x = -1.95 + k * .34; m.cyl((x, 5.7, .92), (x, 5.7, .97), .07, 'paint_black', 14); m.cyl((x, 5.7, .97), (x, 5.7, 1.12 + k * .03), .02, c, 12, .06); m.ball((x, 5.7, 1.18 + k * .03), .055, c, 14)
        for x, y, h in ((2.0, .75, .42),):
            m.cyl((x, y, .06), (x, y, .06 + h), .2, 'wall', 20, .25)
            for k in range(15):
                a, out_, up, w = k * 2.4, random.uniform(.18, .36), random.uniform(.5, 1.0), random.uniform(.04, .07); C, D = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0))
                mid = lambda t: Vector((x, y, h)) + C * out_ * t + Vector((0, 0, up * (1.7 * t - t * t)))
                m.loft([[mid(t) + D * q * (.012 + w * sin(pi * t ** .8)) + Vector((0, 0, g)) for q, g in ((-1, .012), (0, 0), (1, .012), (0, -.006))] for t in (i / 8 * .99 for i in range(9))], 'paint_leaf')
        m.box(-.6, 2.6, .062, 2.9, 3.4, .012, 'cloth_blue', 0); m.box(-.6, 2.6, .064, 2.6, 3.1, .013, 'cloth_pale', 0)
        lamp(m, -.9, 2.2, 'glow_white', 2.0); lamp(m, .1, 4.4, 'glow_amber', 1.8)

    room('empty', empty, back='brick'); room('server', server); room('lounge', lounge, back='brick', floor='floor'); room('workshop', workshop, back='wall', floor='floor'); room('dispatch', dispatch); room('office', office, back='wall', floor='floor')
    m = Mesh()  # service riser, for the rooms the lift doesn't pass
    m.box(1.41, 6.13, 0, 1.75, .34, 3.45, 'plate_dark', .02)
    for x in (1.13, 1.86):
        m.box(x, 5.955, .12, .66, .03, 2.1, 'plate', .02); m.box(x + (.24 if x < 1.5 else -.24), 5.93, 1.05, .03, .03, .22, 'paint_steel', .008)
    for k in range(6):
        m.box(1.5, 5.95, 2.5 + k * .1, 1.2, .02, .05, 'plate', .006)
    m.box(1.5, 5.945, 2.34, .5, .015, .06, 'glow_amber', 0)
    out.append(m.finish('room_riser'))
    m = Mesh()  # behind the units in the front row: closes the gap the lift or riser needs, and tops the low wall
    m.box(1.41, 6.125, 0, 1.76, .35, .06, 'plate_dark', 0); m.box(1.415, 6.24, .06, 1.75, .12, .94, 'wall_dark', 0); m.box(0, 6.24, 1.0, 4.66, .16, .05, 'plate', .01)
    out.append(m.finish('room_sill'))
    return out


def walls(m, back):
    m.box(-7.18, 1.7 - FRONT / 2, 0, .24, 6.9 + FRONT, 3.45, back, 0)
    for y in (-1.68, -1.68 - FRONT):
        m.box(-7.18, y, 0, .32, .24, 3.45, 'plate_dark', .02)
    m.box(7.18, 1.7 - FRONT / 2, 0, .16, 6.9 + FRONT, .55, 'paint_white', .02); m.box(7.18, 1.7 - FRONT / 2, .55, .2, 6.95 + FRONT, .05, 'plate', .01)
    for a, b in ((-7.3, 5.26), (6.92, 7.3)):
        m.box((a + b) / 2, 5.2, 0, b - a, .24, 3.45, back, 0)
    m.box(0, -1.72 - FRONT, -.02, 14.6, .3, .1, 'plate', .02); m.box(0, -1.88 - FRONT, .0, 14.5, .02, .05, 'glow_cyan', 0)


def level():
    m = Mesh(); walls(m, 'brick')  # the frame round six units; origin on the slab below
    for y in (.62, .62 - FRONT):
        m.box(7.12, y, .06, .08, 1.24, 1.0, 'paint_white', 0); m.box(7.12, y, 1.06, .1, 1.24, .04, 'plate', .01)  # the last unit's way through leads nowhere
    m.box(0, -2.65, 0, 14.1, 2.1, .06, 'floor', 0)  # the corridor between the two rows
    for y in (-1.72, -3.58):
        m.box(0, y, .06, 14.0, .03, .005, 'glow_cyan', 0)
    for x, w in ((-4.72, 1.3), (0, 1.3), (3.2, 1.0)):  # benches under the partitions, and planters
        m.box(x, -3.28, .36, w, .36, .07, 'paint_wood', .02); m.box(x - w * .38, -3.28, .06, .07, .3, .3, 'plate_dark', .01); m.box(x + w * .38, -3.28, .06, .07, .3, .3, 'plate_dark', .01)
    r = random.Random(5)
    for x in (-6.7, -2.36, 2.2):
        m.box(x, -3.28, .06, .42, .42, .4, 'wall', .03); m.ball((x, -3.28, .72), (.25, .25, .34), 'paint_leaf', 9)
    return m.finish('level')


def lid():
    m = Mesh(); slab(m, 3.45, .25, holes=(CREW, *SHAFTS)); m.box(0, -1.80 - FRONT, 3.45, 14.6, .06, .25, 'plate_dark', .02)
    return m.finish('lid')


def sign():
    m = Mesh(); m.at = Matrix.Translation((0, -FRONT, 0))
    m.box(-4.3, -1.95, 3.5, 4.4, .12, .85, 'paint_dark', .03); m.text('NIGHT SHIFT', -4.3, -2.03, 3.93, .40, 'glow_pink', .05); ribbon(m, [(-6.45, 3.51), (-2.15, 3.51)], -2.014, .03)
    m.box(3.9, -1.95, 3.5, 5.0, .12, .85, 'paint_dark', .03); m.text('ORBITAL FREIGHT', 3.9, -2.03, 3.93, .33, 'glow_cyan', .05); ribbon(m, [(1.45, 3.51), (6.35, 3.51)], -2.014, .03)
    return m.finish('sign')


# the rack hall on the first floor. Places must match RACKS and SHELVES in src/layout.js
RACKS = ((-6.3, 4.5, 5, 3, 'A'), (-6.3, 1.0, 5, 3, 'B'), (-6.3, 0, 4, 2, 'C'), (3.95, 1.0, 3, 3, 'D'), (-6.3, -9.5, 4, 2, 'E'), (3.1, 0, 4, 2, 'COLD'), (4.1, -2.45, 3, 3, 'F'), (-6.3, -5.65, 3, 3, 'G'), (3.1, -6.0, 4, 3, 'H'), (3.1, -9.5, 4, 3, 'I'))
SHELVES = (.14, 1.18, 1.76)


def hall():
    m = Mesh(); walls(m, 'corr'); pierced(m, (-7.0, 7.0, -1.65 - FRONT, 5.06), 0, .06, 'floor', [*SHAFTS, (*CREW[:3], 9)])
    for z, c in ((2.35, 'band_c'), (2.42, 'band_d'), (2.49, 'band_e')):
        m.box(-1.0, 5.07, z, 12.4, .012, .05, c, 0)
    for x, y, n, _, name in RACKS:  # where each bay goes, seen until it's built
        w = n * 1.1; c = x + w / 2 - .55
        for q in (-1, 1):
            m.box(c, y + q * .52, .06, w, .05, .004, 'paint_line', 0); m.box(c + q * w / 2, y, .06, .05, 1.08, .004, 'paint_line', 0)
    for x, y, w in ((-4.0, 2.75, 5.6), (4.9, 2.75, 3.8), (-4.4, -3.9, 4.8), (4.4, -4.2, 4.8), (-4.4, -7.6, 4.8), (4.4, -7.75, 4.8)):  # the wide aisles for lifting gear
        m.box(x, y, .06, w, .06, .004, 'paint_yellow', 0)
        for k in range(round(w / .9)):
            for s in (-1, 1):
                m.box(x - w / 2 + .45 + k * .9, y + s * .16, .06, .4, .05, .005, 'paint_line', 0, rot=s * .6)
    for x, y, d in GOODS:  # keep clear before the belts
        m.box(x - d * .82, y + d * 2.45, .06, .06, 4.9, .004, 'paint_yellow', 0)  # people work along the open side
        for s in range(3):
            for q in (-1, 1):  # chevrons: away from the lift up, towards the lift down
                m.box(x + q * .13, y + d * (5.2 + s * .5), .06, .07, .36, .005, 'glow_cyan' if d > 0 else 'glow_amber', 0, rot=q * .8)
    for x in (.5, 1.5, 3.6, 4.5):  # charging posts for the gear kept up here
        m.box(x, 4.9, .06, .46, .16, .62, 'plate_dark', .03); m.box(x, 4.815, .36, .22, .02, .14, 'glow_screen', 0); m.box(x, 4.985, .56, .36, .02, .04, 'glow_cyan', 0); m.box(x, 4.13, .06, .62 if x > 2 else .5, 1.2, .004, 'paint_black', 0)
    return m.finish('hall')


def rack(i):
    """One bay. Origin on the hall floor under its first cell, cells 1.1 apart."""
    _, _, n, high, name = RACKS[i]; cold = name == 'COLD'; m = Mesh(); w = n * 1.1; top = SHELVES[high - 1] + (.95 if cold else .35)
    for k in range(n + 1):
        x = -.55 + k * 1.1
        for y in (-.47, .47):
            m.box(x, y, 0, .07, .06, top, 'paint_white' if cold else 'rust_yellow', .008)
        for z in SHELVES[:high]:
            m.box(x, 0, z - .11, .05, .9, .06, 'paint_steel', 0)
    for z in SHELVES[:high]:
        for y in (-.47, .47):
            m.box(w / 2 - .55, y, z - .1, w, .05, .1, 'paint_white' if cold else 'rust_teal', .008)
        m.box(w / 2 - .55, 0, z - .03, w, .86, .03, 'plate', 0); m.box(w / 2 - .55, -.5, z - .07, w, .012, .02, 'glow_cyan' if cold else 'glow_cool', 0)
        for k in range(n):
            m.box(k * 1.1, -.502, z - .09, .22, .012, .06, 'tag', 0)
    m.box(-.55, -.53, top - .3, .34, .03, .3, 'paint_dark', .01)
    m.text(name[0], -.55, -.56, top - .15, .2, 'glow_cyan' if cold else 'glow_white', .01)
    if cold:  # an insulated box: open towards the aisle, glass towards the room
        m.box(w / 2 - .55, -.56, 0, w + .2, .05, top + .1, 'paint_glass', .01); m.box(-.66, 0, 0, .08, 1.1, top + .1, 'paint_white', .02); m.box(w - .44, 0, 0, .08, 1.1, top + .1, 'paint_white', .02)
        for q in (-1, 1):
            m.box(w / 2 - .55, q * .56, top + .02, w + .2, .1, .1, 'paint_white', .02); m.box(w / 2 - .55, q * .56, top, w, .04, .02, 'glow_cyan', 0)
        for k in range(n + 1):
            m.box(-.55 + k * 1.1, -.6, 0, .05, .03, top + .1, 'paint_white', .008)
        m.cyl((w / 2 - .55, .1, top + .12), (w / 2 - .55, .1, top + .3), .3, 'paint_white', 24, bevel=.04); m.cyl((w / 2 - .55, .1, top + .3), (w / 2 - .55, .1, top + .32), .22, 'glow_cyan', 24)
        m.box(w / 2 - .55, 0, top + .06, w + .2, 1.1, .06, 'paint_white', .02)
    return m.finish(f'rack_{i}')


def goods():
    """The two goods lifts: an open shaft, one piece a floor, the cage, the roller deck before it and the shutter between. They're modelled facing the camera; src/stage.js turns them and sets them in the middle of the building."""
    def rollers(m, y0, y1, w):
        for s in (-1, 1):
            m.box(s * (w / 2 - .035), (y0 + y1) / 2, .36, .07, y1 - y0, .16, 'rust_yellow', .015); m.box(s * (w / 2 + .003), (y0 + y1) / 2, .42, .01, y1 - y0 - .1, .03, 'glow_cyan', 0)
        n = round((y1 - y0 - .06) / .1285)
        for k in range(n):
            y = y0 + .03 + (k + .5) * (y1 - y0 - .06) / n; m.cyl((-w / 2 + .07, y, .455), (w / 2 - .07, y, .455), .045, 'paint_steel', 10)
        m.box(0, (y0 + y1) / 2, .3, w - .12, y1 - y0 - .06, .05, 'plate_dark', 0)
    m = Mesh(); rollers(m, 2.12, 2.82, 1.34)  # one more row, bought later
    for x in (-.6, .6):
        m.box(x, 2.21, 0, .09, .09, .38, 'plate_dark', .01); m.box(x, 2.21, 0, .18, .18, .02, 'plate_dark', 0)
    m.finish('goods_more')
    m = Mesh(); rollers(m, 2.81, 4.91, 1.34)  # belt: three rows of boxes. It starts at y 4.91
    for x in (-.6, .6):
        for y in (2.90, 3.86, 4.82):
            m.box(x, y, 0, .09, .09, .38, 'plate_dark', .01); m.box(x, y, 0, .18, .18, .02, 'plate_dark', 0)
    for s in (-1, 1):  # scanner arch: what tells the racks which zone is coming
        m.box(s * .7, 4.885, 0, .07, .05, 1.72, 'plate_dark', .015); m.box(s * .662, 4.885, .56, .01, .03, 1.0, 'glow_red', 0)
    m.box(0, 4.885, 1.66, 1.47, .05, .1, 'plate_dark', .015); m.box(0, 4.885, 1.65, 1.2, .03, .012, 'glow_red', 0)
    m.finish('goods_deck')
    m = Mesh()  # shaft and the frame round its opening
    for s in (-1, 1):  # posts and rings, with low guards, so you see through it to what's behind
        for y in (5.24, 6.86):
            m.box(s * .80, y, 0, .09, .09, 3.66, 'plate_dark', .012)
        m.box(s * .74, 6.03, 0, .05, .12, 3.66, 'paint_steel', 0); m.box(s * .848, 6.86, 0, .012, .03, 3.6, 'glow_cool', 0)
        m.box(s * .80, 6.05, .06, .04, 1.55, .95, 'wall_dark', 0); m.box(s * .80, 6.05, 1.01, .07, 1.6, .06, 'rust_yellow', .01)
        for z in (2.3, 3.55):
            m.box(s * .80, 6.05, z, .06, 1.6, .08, 'plate', .01)
        m.cyl((s * .80, 5.28, 1.1), (s * .80, 6.82, 2.3), .016, 'paint_steel', 6); m.cyl((s * .80, 5.28, 2.4), (s * .80, 6.82, 3.55), .016, 'paint_steel', 6)
        m.box(s * .79, 4.98, 0, .1, .1, 1.98, 'rust_yellow', .015); m.box(s * .79, 4.925, .1, .03, .012, 1.8, 'glow_amber', 0)
    m.box(0, 6.86, .06, 1.6, .04, .95, 'wall_dark', 0); m.box(0, 6.86, 1.01, 1.6, .07, .06, 'rust_yellow', .01)
    for z in (2.3, 3.55):
        m.box(0, 6.86, z, 1.6, .06, .08, 'plate', .01)
    m.box(0, 4.96, 1.95, 1.68, .14, .3, 'rust_yellow', .02)
    rollers(m, 4.95, 5.29, 1.34); m.finish('goods_shaft')
    for name, word in (('goods_up', 'TO RACKS'), ('goods_down', 'TO DOCKS')):
        m = Mesh(); m.text(word, 0, 4.88, 2.1, .19, 'paint_black', .012); m.finish(name)
    m = Mesh(); rollers(m, 5.32, 6.74, 1.34)  # cage
    m.box(0, 6.03, .02, 1.36, 1.42, .06, 'plate_dark', .01); m.box(0, 6.03, 1.84, 1.4, 1.46, .07, 'paint_dark', .02); m.box(0, 6.03, 1.825, 1.0, .9, .016, 'glow_white', 0)
    for x in (-.67, .67):
        for y in (5.33, 6.73):
            m.box(x, y, .02, .05, .05, 1.84, 'paint_steel', .01)
        m.box(x, 6.03, 1.0, .045, 1.4, .05, 'rust_yellow', .012)
    m.finish('goods_cage')
    m = Mesh()  # shutter: rolls up under the header. Origin at its top
    for k in range(13):
        m.box(0, 5.09, -1.92 + k * .148, 1.48, .035, .14, 'shutter', .012)
    m.box(0, 5.07, -1.92, 1.48, .05, .06, 'rust_yellow', .01)
    m.finish('goods_shutter')
    for n, (y, face) in enumerate(((3.9, -1), (.1, 1), (-1.7, -1), (-5.5, 1), (-7.25, -1), (-11.05, 1))):  # a floor bay before each dock; y is the middle of its back row, face the way out
        m = Mesh(); x0, x1, a, b = 2.95, 5.2, y - face * .35, y + face * 1.05; lo, hi = min(a, b), max(a, b)
        for q in (lo, hi):
            m.box((x0 + x1) / 2, q, .001, x1 - x0 + .06, .06, .004, 'paint_yellow', 0)
        for q in (x0, x1):
            m.box(q, (lo + hi) / 2, .001, .06, hi - lo, .004, 'paint_yellow', 0)
        for k in range(1, 3):
            m.box(x0 + k * .75, (lo + hi) / 2, .001, .02, hi - lo - .1, .003, 'paint_line', 0)
        m.box((x0 + x1) / 2, (lo + hi) / 2, .001, x1 - x0 - .1, .02, .003, 'paint_line', 0)
        for q in (x0 + .12, x1 - .12):
            m.box(q, b, .002, .24, .06, .006, 'glow_amber', 0)
        m.at = Matrix.Translation((x1 + .24, (lo + hi) / 2, .004)) @ Matrix.Rotation(-pi / 2, 4, 'X'); m.text(str(n + 1), 0, 0, 0, .42, 'paint_yellow', .003); m.at = Matrix()
        m.finish(f'bay_{n}')
    m = Mesh(); x0, x1 = .4, 2.65  # the same-day area: two rows back to back, behind the lift down. Must match BAY.today in src/layout.js
    for q in (-.7, .7):
        m.box((x0 + x1) / 2, q, .001, x1 - x0 + .06, .06, .004, 'glow_cyan', 0)
    for q in (x0, x1):
        m.box(q, 0, .001, .06, 1.4, .004, 'glow_cyan', 0)
    for k in range(1, 3):
        m.box(x0 + k * .75, 0, .001, .02, 1.3, .003, 'paint_line', 0)
    m.box((x0 + x1) / 2, 0, .001, x1 - x0 - .1, .02, .003, 'paint_line', 0)
    m.at = Matrix.Translation(((x0 + x1) / 2, .92, .004)) @ Matrix.Rotation(-pi / 2, 4, 'X'); m.text('SAME DAY', 0, 0, 0, .26, 'paint_yellow', .003); m.at = Matrix()
    m.finish('bay_today')


def roof():
    m = Mesh()
    for y, w, d, x in ((-1.72 - FRONT, 14.7, .2, 0), (5.2, 12.61, .2, -1.045), (5.2, .43, .2, 7.135)):
        m.box(x, y, 0, w, d, .55, 'wall', .03)
    for s in (-1, 1):
        m.box(s * 7.25, 1.75 - FRONT / 2, 0, .2, 7.0 + FRONT, .55, 'wall', .03)
    slab(m, 0, .03, 6.8, 14.3, 'asphalt')
    ac(m, -5.4, 3.6, .03, 1.7); ac(m, -3.2, 3.9, .03, 1.4)
    m.cyl((2.7, 4.0, .8), (2.7, 4.0, 2.6), .95, 'rust', 28, bevel=.04); m.cyl((2.7, 4.0, 2.6), (2.7, 4.0, 3.1), 1.0, 'rust_red', 28, .1)
    for a in range(4):
        m.cyl((2.7 + cos(a * pi / 2 + .8) * .7, 4.0 + sin(a * pi / 2 + .8) * .7, 0), (2.7 + cos(a * pi / 2 + .8) * .7, 4.0 + sin(a * pi / 2 + .8) * .7, .85), .06, 'plate_dark', 8)
    pipe(m, [(2.7, 3.1, .4), (1.0, 3.1, .4), (1.0, 4.6, .4), (-2, 4.6, .4)], .08, 'plate')
    for k in range(3):  # skylights, solar panels, vents and a duct over the new half
        m.box(-5.0 + k * 1.9, -1.3, .03, 1.5, 1.5, .3, 'wall', .02); m.box(-5.0 + k * 1.9, -1.3, .33, 1.4, 1.4, .06, 'paint_glass', .02); m.box(-5.0 + k * 1.9, -1.3, .30, 1.2, 1.2, .02, 'glow_soft', 0)
    for x in (1.6, 3.5, 5.4):
        for y in (-3.6, -5.4):
            m.box(x, y, .42, 1.7, 1.3, .05, 'paint_glass', .01, tilt=(rad(14), 0)); m.box(x, y, .38, 1.76, 1.36, .04, 'plate', .01, tilt=(rad(14), 0))
            for q in (-.7, .7):
                m.box(x + q, y + .45, .03, .06, .06, .5, 'plate_dark', 0); m.box(x + q, y - .45, .03, .06, .06, .26, 'plate_dark', 0)
    ac(m, -5.6, -4.4, .03, 1.7); ac(m, -3.4, -4.4, .03, 1.7); ac(m, -1.2, -4.6, .03, 1.4)
    pipe(m, [(-6.6, -5.6, .3), (.2, -5.6, .3), (.2, -2.6, .3)], .12, 'plate')
    for x in (-6.2, -.2):
        m.cyl((x, -6.6, 0), (x, -6.6, .9), .22, 'plate', 16); m.cyl((x, -6.6, .9), (x, -6.6, 1.05), .32, 'plate_dark', 16, .2)
    m.at = Matrix.Translation((0, -7.6, 0))  # billboard, over the street
    for x in (-3.4, -1, 1.4, 3.8):
        m.box(x - .2, .5, 0, .12, .12, 3.6, 'plate_dark', .01); m.cyl((x - .2, .55, 2.6), (x - .2, 2.1, .1), .04, 'plate_dark', 6)
    m.box(0, .38, .95, 8.4, .16, 2.5, 'paint_dark', .05); ribbon(m, bend((-4.15, 1.05), (5.4, 2.45), .7)[:-1] + [(4.15, 2.45)], .293, .14); None
    for z in (.95, 3.42):
        m.box(0, .28, z, 8.2, .03, .05, 'glow_soft', 0)
    m.text('NIGHT SHIFT', -2.1, .27, 2.6, .46, 'glow_pink', .1); m.text('ANYWHERE BY DAWN', 2.25, .27, 1.4, .22, 'glow_cyan', .04)
    m.at = Matrix()
    m.cyl((-6.3, 1, 0), (-6.3, 1, 5.5), .05, 'paint_steel', 8, .015); m.ball((-6.3, 1, 5.5), .07, 'glow_red', 10)
    for z in (2.6, 3.4, 4.2):
        m.cyl((-6.8, 1, z), (-5.8, 1, z), .015, 'paint_steel', 5)
    m.lathe([(0, .1), (.5, .16), (.85, .38), (.9, .45)], 'plate', 24, c=Vector((-1.6, 2.6, .8))); m.cyl((-1.6, 2.6, 0), (-1.6, 2.6, .9), .06, 'plate_dark', 8)
    return m.finish('roof')


def city():
    """Backdrop, unlit by the bake: its windows and signs are the light."""
    m = Mesh()
    r = random.Random(21)
    for row, (y0, h0, h1, n) in enumerate(((17, 5, 9, 11), (34, 9, 19, 9), (62, 18, 44, 9), (104, 35, 80, 10))):
        span = 46 + row * 40
        for i in range(n):
            x, w, d, h = -span / 2 + (i + .5) * span / n + r.uniform(-2, 2) + 4, span / n * r.uniform(.75, 1.0), r.uniform(9, 15), r.uniform(h0, h1)
            f = 'flats' if r.random() < (.75, .55, .3, .2)[row] else 'tower'
            y = y0 + r.uniform(0, 8) + d / 2
            m.box(x, y, -.2, w, d, h, f, 0); m.box(x, y, h - .2, w + .5, d + .5, .7, 'wall_dark', 0)
            if r.random() < .6:
                m.box(x + r.uniform(-.2, .2) * w, y, h, w * .45, d * .5, r.uniform(2, 9), f, 0)
            for _ in range(2):
                m.box(x + r.uniform(-.35, .35) * w, y - d * .2, h, r.uniform(.8, 2), 1, r.uniform(1, 3), 'plate_dark', 0)
            if r.random() < .5:
                m.cyl((x, y, h), (x, y, h + r.uniform(5, 14)), .12 + row * .06, 'plate_dark', 5); 
            if row < 3 and r.random() < .75:
                g, s = r.choice(('glow_pink', 'glow_cyan', 'glow_violet', 'glow_amber', 'glow_green')), (1.6, 3, 5)[row]
                word = r.choice(('TRANSIT', 'HOTEL', 'ORBITAL', 'PORT 9', 'LEVEL 4', 'CLINIC'))
                sx, z = x + r.choice((-.36, .36)) * w, h * r.uniform(.8, .98)
                m.box(sx, y - d / 2 - .3 * s * .5, z - len(word) * s * 1.05 + s * .55, s * 1.25, .25, len(word) * s * 1.05 + s * .1, 'paint_dark', .04)
                m.text(word, sx, y - d / 2 - .3 * s * .5 - .16, z, s, g, .06, True)
    for x, y, h, k in ((-7, 40, 21, 2.0), (17, 62, 40, 3.6), (33, 48, 27, 2.4), (-30, 78, 48, 4.4)):  # saucer towers
        m.lathe([(k * .75, 0), (k * .28, h * .35), (k * .20, h * .7), (k * .42, h)], 'paint_white', 20, c=Vector((x, y, 0)))
        m.lathe([(k * .4, h - k * .2), (k * 1.9, h + k * .22), (k * 2.05, h + k * .36), (k * 1.9, h + k * .5)], 'band_c', 36, c=Vector((x, y, 0))); m.lathe([(k * 1.86, h + k * .5), (k * 1.6, h + k * .95)], 'glow_soft', 36, c=Vector((x, y, 0)))
        m.lathe([(k * 1.7, h + k * .95), (k * .9, h + k * 1.35), (k * .1, h + k * 1.5), (.05, h + k * 3.4)], 'paint_white', 36, c=Vector((x, y, 0)))
    for x, y, q in ((-30, 34, 9), (22, 36, 7)):  # domes
        m.ball((x, y, 11), q, 'rust_teal' if x < 0 else 'paint_white', 28); m.cyl((x, y, 0), (x, y, 12), q * .99, 'wall', 32); m.cyl((x, y, 11.3), (x, y, 12), q * 1.04, 'band_c', 32)
    m.box(4, 13.2, 10.2, 150, .7, .8, 'paint_white', .02); m.box(4, 12.83, 10.45, 150, .02, .25, 'band_c', 0)  # monorail beam
    for k in range(9):
        m.box(-56 + k * 15, 13.2, -.2, .8, .7, 10.4, 'paint_white', .04); m.box(-56 + k * 15, 13.2, 9.4, 1.8, .72, .8, 'paint_white', .04)
    for s, x, y, h in ((1, -19, 13, 17), (1, 27.5, 12, 21)):  # close neighbours framing the shot
        m.box(x, y, -.2, 10, 13, h, 'flats', 0); m.box(x, y, h - .2, 10.6, 13.6, .6, 'wall_dark', .05)
    m.box(-19, -.5, -.2, 10.4, 14, 13, 'flats', 0); m.box(27, 1, -.2, 10, 9, 11, 'flats', 0)
    m.finish('city')


# ---------------------------------------------------------------- lanes, boxes, lifting gear
def props():
    def carton(name, w, d, h):
        m = Mesh()
        m.box(0, 0, 0, w, d, h, 'card', .008); m.box(0, 0, h - .001, .055, d * 1.0, .003, 'paint_tape', 0)
        for s in (-1, 1):
            m.box(0, s * (d / 2), h - .09, .055, .003, .09, 'paint_tape', 0)
        m.box(w * .24, -d / 2 - .001, h * .42, w * .34, .004, h * .34, 'tag', 0); m.box(-w * .22, d * .12, h, w * .3, d * .4, .003, 'tag', 0)
        m.box(w * .24, -d / 2 - .003, h * .5, w * .26, .004, .012, 'paint_black', 0)
        m.finish(name)

    def case(name, w, d, h):
        m = Mesh()
        m.box(0, 0, 0, w, d, h * .62, 'paint_dark', .018, segs=2); m.box(0, 0, h * .64, w, d, h * .36, 'paint_dark', .018, segs=2); m.box(0, 0, h * .6, w * .96, d * .96, h * .07, 'paint_black', 0)
        for x in (-.32, .32):
            m.box(x * w, -d / 2 + .004, h * .52, .04, .012, .07, 'paint_steel', .003)
            m.box(x * w, 0, h * .3, .03, d + .003, .02, 'plate', 0)
        m.box(0, -d / 2 + .0, h * .2, w * .4, .006, h * .2, 'tag', 0); m.box(0, 0, h - .002, w * .5, d * .5, .004, 'tag', 0); m.box(w * .36, -d / 2, h * .78, .03, .006, .02, 'glow_green', 0)
        m.finish(name)
    carton('box_S0', .34, .28, .26); case('box_S1', .34, .28, .26); carton('box_M0', .5, .4, .36); case('box_M1', .5, .4, .36)

    def crate(name, w, d, h, body, edge):
        m = Mesh()
        m.box(0, 0, .03, w - .05, d - .05, h - .05, body, .01)
        t = .07 if w < .9 else .1
        for a in (-1, 1):
            for b in (-1, 1):
                m.box(a * (w - t) / 2, b * (d - t) / 2, 0, t, t, h, edge, .012)
                m.box(0, a * (d - t) / 2, (h - t) / 2 + b * (h - t) / 2, w - .01, t, t, edge, .012); m.box(a * (w - t) / 2, 0, (h - t) / 2 + b * (h - t) / 2, t, d - .01, t, edge, .012)
        for s in (-1, 1):
            m.box(0, s * (d / 2 - .022), h * .3, w * .44, .02, h * .36, 'tag', 0); m.box(s * (w / 2 - .022), 0, h * .3, .02, d * .44, h * .36, 'tag', 0)
            for k in (-1, 1):
                m.box(k * w * .33, s * (d / 2 - .02), h * .16, .03, .02, h * .68, edge, 0)
        m.box(0, 0, h - .024, w * .5, d * .5, .02, 'tag', 0)
        m.finish(name)
    crate('box_L0', .72, .62, .62, 'rust_teal', 'plate_dark'); crate('box_L1', .72, .62, .62, 'rust_red', 'plate_dark'); crate('box_XL0', 1.0, .9, .85, 'corr', 'rust_yellow'); crate('box_XL1', 1.0, .9, .85, 'plate_dark', 'rust_red')

    for name, w, body in (('dolly', .5, 'rust_yellow'), ('grav', .72, 'rust_red')):
        m = Mesh()  # origin under the grip, load ahead at -y. Grip bar height 1.02, clamp face at .62
        for s in (-1, 1):
            m.cyl((s * .22, 0, 1.02), (s * .1, 0, 1.02), .017, 'paint_black', 12); m.cyl((s * .1, 0, 1.02), (s * .1, -.16, 1.02), .015, 'paint_steel', 10); m.box(s * .1, -.2, .98, .05, .1, .08, 'paint_dark', .01)
        m.cyl((-.1, 0, 1.02), (.1, 0, 1.02), .015, 'paint_steel', 10)
        m.box(0, -.33, .9, w * .85, .3, .3, body, .05, segs=2); m.box(0, -.175, 1.07, .16, .012, .08, 'glow_screen', 0)
        for s in (-1, 1):
            m.cyl((s * w * .42, -.33, .84), (s * w * .42, -.33, .92), .1, 'paint_dark', 18, bevel=.01); m.cyl((s * w * .42, -.33, .825), (s * w * .42, -.33, .842), .075, 'glow_thrust', 18)
        for s in (-1, 1):
            m.box(s * w * .28, -.47, .75, .06, .05, .85, 'plate_dark', .008)
        g = m.finish(name)
        m = Mesh()  # mast and clamp; origin level with the bottom of the load
        for s in (-1, 1):
            m.box(s * w * .28, -.52, .05, .04, .04, .95, 'paint_steel', .008)
        m.box(0, -.56, .08, w, .07, .42, 'paint_dark', .02); m.box(0, -.6, .12, w * .9, .034, .34, body, .01); m.box(0, -.61, .27, w * .7, .02, .04, 'glow_cyan', 0)
        m.finish(name + '_mast', (0, 0, 0), g)


# ---------------------------------------------------------------- vehicles: nose +x, tail at the origin
def jet(m, x, y, z, r):
    m.cyl((x, y, z), (x, y, z + .22), r, 'paint_dark', 22, bevel=.03); m.cyl((x, y, z - .015), (x, y, z), r * .74, 'glow_thrust', 22)


def vehicles():
    m = Mesh()  # van: open tail, bed at .62
    m.box(1.75, 0, .5, 3.5, 1.9, .12, 'plate_dark', 0)
    arch = lambda w, r, top: [(w, .42), *((w - r + cos(t) * r, top - r + sin(t) * r) for t in (pi / 2 * k / 8 for k in range(9)))]
    out, in_ = arch(1.0, .30, 2.47), arch(.93, .24, 2.40)
    ring = [*out, *((-y, z) for y, z in out[::-1]), *((y * -1, z) for y, z in in_), *in_[::-1]]
    m.loft([[(x, y, z) for y, z in ring] for x in (-.02, 3.5)], 'paint_body')
    for s in (-1, 1):
        m.box(1.75, s * .922, .62, 3.4, .012, 1.5, 'corr', 0)
        m.box(.0, s * .93, .55, .06, .1, .5, 'glow_red', .01); m.cyl((.1, s * .9, 2.5), (3.2, s * .9, 2.5), .03, 'paint_steel', 6)
        for x in (.75, 4.35):
            pod(m, x, s * .94, .28, 1.3, .2, .40); jet(m, x, s * .9, .14, .3)
    m.box(3.46, 0, .5, .08, 1.85, 1.85, 'plate_dark', 0); m.box(1.7, 0, 2.36, 2.6, .1, .03, 'glow_white', 0)
    m.box(-.02, 0, 2.42, .5, 1.9, .06, 'paint_body', .02, tilt=(0, rad(12)))  # tail door, lifted like an awning
    b = Hull([(3.47, 1.0, .44, 2.47), (4.0, .998, .44, 2.47), (4.45, .985, .43, 2.36), (4.85, .96, .42, 1.98), (5.2, .92, .42, 1.46), (5.42, .84, .45, 1.14), (5.55, .68, .52, .95), (5.60, .40, .60, .84)], 5)
    b.solid(m, 'paint_body', 56)
    b.skin(m, 'paint_glass', 4.32, 5.08, 1.40, nt=40); b.skin(m, 'paint_glass', 3.76, 4.24, 1.40, 2.16)
    b.skin(m, 'glow_cool', 5.12, 5.595, .80, .85, off=.008); b.skin(m, 'paint_dark', 4.95, 5.59, .46, .62)
    m.box(3.8, 0, 2.44, .5, 1.2, .14, 'paint_dark', .04); m.box(4.055, 0, 2.48, .02, .95, .06, 'glow_pink', 0)
    for s in (-1, 1):
        f, Y = ('+y' if s > 0 else '-y'), s * 1.012
        for x in (.6, 1.45, 2.3, 3.15):
            m.box(x, s * 1.0, .5, .014, .012, 1.66, 'paint_black', 0)
        for z in (.96, 2.02):
            m.box(1.75, s * 1.0, z, 3.4, .012, .012, 'paint_black', 0)
            for k in range(17):
                m.cyl((.12 + k * .205, s * 1.0, z + .05), (.12 + k * .205, s * 1.011, z + .05), .011, 'paint_steel', 6)
        ribbon(m, bend((.05, .60), (3.45, 1.24), .32), s * 1.013, .06, s)
        m.decal(*LABEL(1), .33, Y, 1.62, .3, .3, f); m.decal(*LABEL(0), 2.72, Y, .8, .34, .34, f); m.decal(*LABEL(2), 3.3, Y, 1.9, .24, .24, f)
        for k in range(4):
            m.decal(*LEAK(k + 1), .5 + k * .85, Y + s * .004, 1.95, .8, .95, f)
        m.decal(*GRIME(1), 1.0, Y + s * .006, .85, 1.7, .9, f); m.decal(*GRIME(0), 2.6, Y + s * .006, .85, 1.7, .9, f)
        m.box(3.66, s * .99, .6, .012, .03, 1.45, 'paint_black', 0); m.box(3.9, s * 1.0, 1.22, .18, .03, .035, 'paint_steel', .008); m.ball((4.62, s * 1.0, 1.30), (.15, .07, .045), 'paint_dark', 16)
        for k in range(5):
            m.box(4.3 + k * .09, s * .985, .82, .035, .02, .2, 'paint_black', 0)
    for x in (.7, 1.7, 2.7):
        m.box(x, 0, 2.46, .05, 1.8, .05, 'paint_steel', .01)
    m.box(2.2, .35, 2.5, .9, .6, .26, 'paint_dark', .04); m.cyl((2.2, .35, 2.76), (2.2, .35, 2.78), .2, 'paint_steel', 18); m.cyl((3.2, -.7, 2.45), (3.2, -.7, 3.2), .01, 'paint_black', 5)
    m.finish('van')

    m = Mesh()  # bike: rack at .78, saddle at 1.62, pegs and bars placed for the rider
    m.box(.5, 0, .73, 1.0, .82, .05, 'plate_dark', .01)
    for s in (-1, 1):
        m.box(.5, s * .4, .78, 1.0, .02, .06, 'paint_accent', .005); m.cyl((.2, s * .3, .72), (1.1, s * .16, .5), .025, 'paint_steel', 8); m.cyl((1.62, s * .16, .42), (1.62, s * .33, .42), .025, 'paint_steel', 8)
        m.cyl((2.05, s * .05, 1.08), (1.98, s * .32, 1.12), .017, 'paint_black', 10); m.box(.0, s * .3, .72, .03, .12, .05, 'glow_red', 0)
    m.loft([[(x, cos(t) * w, z + sin(t) * h) for t in (2 * pi * i / 14 for i in range(14))] for x, w, h, z in ((.95, .12, .12, .68), (1.25, .17, .15, .7), (1.7, .13, .14, .68), (2.05, .2, .2, .76), (2.45, .15, .16, .74), (2.75, .05, .06, .66))], 'paint_body')
    m.loft([[(x, cos(t) * w, z + sin(t) * h) for t in (2 * pi * i / 12 for i in range(12))] for x, w, h, z in ((1.1, .1, .05, .86), (1.3, .15, .06, .87), (1.6, .13, .05, .86), (1.8, .07, .04, .9))], 'paint_black')
    m.box(2.35, 0, .98, .24, .3, .24, 'paint_glass', .04, tilt=(0, rad(-35))); m.box(2.7, 0, .72, .06, .16, .05, 'glow_cool', 0); m.cyl((1.95, 0, .85), (2.05, 0, 1.1), .03, 'paint_steel', 8)
    for x in (.7, 2.3):
        m.cyl((x, 0, .3), (x, 0, .48), .34, 'paint_dark', 26, bevel=.04); m.cyl((x, 0, .27), (x, 0, .3), .26, 'glow_thrust', 26); m.cyl((x, 0, .38), (x, 0, .41), .35, 'glow_pink', 26); m.box(x, 0, .46, .16, .12, .2, 'paint_steel', .01)
    m.box(1.45, 0, .5, 1.3, .16, .12, 'paint_dark', .03)
    m.finish('bike')

    m = Mesh()  # drone: tray at .5 between the skids
    m.box(.5, 0, .45, 1.0, .82, .05, 'plate_dark', .01)
    for s in (-1, 1):
        m.box(.9, s * .62, .02, 1.5, .06, .06, 'paint_dark', .02)
        for x in (.35, 1.45):
            m.cyl((x, s * .62, .05), (x, s * .42, 1.12), .028, 'paint_steel', 8)
        m.cyl((.1, s * .36, .5), (.1, s * .36, 1.1), .015, 'paint_steel', 6); m.cyl((.95, s * .36, .5), (.95, s * .36, 1.1), .015, 'paint_steel', 6)
    m.loft([[(x, cos(t) * w, 1.28 + sin(t) * h) for t in (2 * pi * i / 18 for i in range(18))] for x, w, h in ((-.05, .22, .1), (.2, .46, .2), (.9, .52, .23), (1.6, .38, .2), (1.95, .14, .1))], 'paint_body')
    m.box(.8, 0, 1.49, .9, .3, .05, 'paint_accent', .02); m.box(1.93, 0, 1.24, .06, .2, .05, 'glow_cyan', 0); m.ball((1.75, 0, 1.12), .1, 'paint_glass', 14)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = Vector((.85 + sx * .85, sy * 1.0, 1.4))
            m.cyl((.85 + sx * .4, sy * .35, 1.32), c, .05, 'paint_dark', 8); m.cyl(c + Vector((0, 0, -.1)), c + Vector((0, 0, .08)), .07, 'paint_steel', 12)
            m.lathe([(.5, -.07), (.56, -.05), (.56, .07), (.52, .09), (.48, .06), (.48, -.05), (.5, -.07)], 'paint_dark', 30, c=c); m.lathe([(.563, -.012), (.563, .02)], 'glow_cyan', 30, c=c)
    m.finish('drone')
    m = Mesh()
    for k in range(4):
        m.at = Matrix.Rotation(k * pi / 2, 4, 'Z'); m.box(.24, 0, 0, .44, .07, .012, 'paint_dark', 0, tilt=(rad(14), 0))
    m.finish('fan')

    m = Mesh()  # sled the porter android tows
    m.box(1.4, 0, .37, 2.8, 1.24, .08, 'plate_dark', .02)
    for s in (-1, 1):
        m.box(1.4, s * .62, .36, 2.8, .05, .12, 'rust_yellow', .01); m.box(1.4, s * .648, .4, 2.6, .008, .03, 'glow_cyan', 0)
        for x in (.5, 2.3):
            jet(m, x, s * .4, .14, .19)
    m.box(2.82, 0, .36, .06, 1.2, .8, 'plate_dark', .02); m.cyl((2.85, 0, .5), (3.25, 0, .92), .025, 'paint_steel', 8)
    for s in (-1, 1):
        f = '+y' if s > 0 else '-y'
        m.decal(*LABEL(0), .3, s * .65, .42, .12, .1, f)
        for k in range(12):
            m.cyl((.12 + k * .235, s * .64, .39), (.12 + k * .235, s * .655, .39), .012, 'paint_steel', 6)
    m.box(2.6, 0, .45, .3, .7, .22, 'paint_dark', .03); m.box(2.44, 0, .5, .01, .4, .06, 'glow_cyan', 0); m.decal(*GRIME(0), 1.3, 0, .452, 2.2, 1.1, 'up', 0); m.decal(*LABEL(2), 2.86, .3, .8, .3, .3, '+x')
    m.finish('sled')

    m = Mesh()  # hauler: reverses to a door in the alley and tips its bed
    m.box(2.6, 0, .55, 5.0, 1.3, .22, 'plate_dark', .03)
    b = Hull([(3.88, 1.055, .48, 2.52), (4.5, 1.055, .48, 2.52), (5.0, 1.04, .48, 2.47), (5.35, 1.0, .50, 2.16), (5.56, .92, .55, 1.62), (5.68, .72, .70, 1.12)], 5)
    b.solid(m, 'rust_teal', 56)
    b.skin(m, 'paint_glass', 4.96, 5.52, 1.46, nt=40); b.skin(m, 'paint_glass', 4.2, 4.86, 1.52, 2.2); b.skin(m, 'glow_white', 5.3, 5.67, .92, .99, off=.008); b.skin(m, 'paint_dark', 5.0, 5.67, .5, .74)
    for s in (-1, 1):
        for x in (.9, 2.4, 4.7):
            pod(m, x, s * .92, .32, 1.1, .2, .36); jet(m, x, s * .9, .16, .3)
    m.box(4.4, 0, 2.5, .3, 1.2, .12, 'glow_amber', .02)
    for s in (-1, 1):
        f, Y = ('+y' if s > 0 else '-y'), s * 1.062
        m.decal(*SIGN(3), 4.65, Y, 1.2, .9, .4, f); m.decal(*LEAK(1), 4.4, Y, 1.7, .8, 1.3, f); m.decal(*GRIME(0), 4.7, Y + s * .003, .9, 1.3, .8, f); m.cyl((3.95, s * .9, 2.4), (3.95, s * .9, 3.2), .07, 'rust', 12); m.box(5.0, s * 1.12, 1.95, .08, .16, .4, 'paint_dark', .02)
        for k in range(3):
            m.box(4.2, s * 1.0, .55 + k * .28, .3, .16, .03, 'plate_dark', .005)
        m.cyl((3.0, s * .55, .35), (3.8, s * .55, .35), .2, 'paint_steel', 16)
    h = m.finish('hauler')
    m = Mesh()
    m.box(1.9, 0, 0, 3.8, 2.1, .1, 'rust', .01); m.box(3.75, 0, .1, .1, 2.1, 1.1, 'rust', .01)
    for s in (-1, 1):
        m.box(1.9, s * 1.02, .1, 3.8, .08, .8, 'rust_yellow', .01)
        for k in range(5):
            m.box(.35 + k * .8, s * 1.08, .05, .1, .05, .85, 'rust', .01)
    for s in (-1, 1):
        f = '+y' if s > 0 else '-y'
        for k in range(4):
            m.decal(*LEAK(k), .75 + k * .8, s * 1.065, .5, .7, .8, f)
        0 and m.decal(*TAG(1 if s > 0 else 3), 1.95, s * 1.066, .5, 1.3, .7, f)
    m.finish('hauler_bed', (0, 0, .82), h)


# ---------------------------------------------------------------- people
J = dict(pelvis=(0, 0, .96), spine=(0, 0, 1.06), chest=(0, 0, 1.21), head=(0, .005, 1.50))
for s, k in ((1, 'l'), (-1, 'r')):
    J.update({f'arm_{k}': (s * .185, .005, 1.405), f'fore_{k}': (s * .19, .01, 1.125), f'hand_{k}': (s * .19, .0, .865), f'fing_{k}': (s * .19, -.004, .775), f'thumb_{k}': (s * .176, -.036, .835),
              f'leg_{k}': (s * .095, 0, .93), f'shin_{k}': (s * .095, .004, .505), f'foot_{k}': (s * .095, .012, .085)})
PARENT = dict(spine='pelvis', chest='spine', head='chest', arm='chest', fore='arm', hand='fore', fing='hand', thumb='hand', leg='pelvis', shin='leg', foot='shin')


def skeleton(name):
    a = bpy.data.armatures.new(name)
    o = bpy.data.objects.new(name, a)
    scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    for n, p in J.items():
        b = a.edit_bones.new(n)
        b.head, b.tail = p, Vector(p) + Vector((0, 0, .08))
        k, _, side = n.partition('_')
        if k in PARENT:
            b.parent = a.edit_bones[PARENT[k] + ('_' + side if side and PARENT[k] not in ('chest', 'pelvis') else '')]
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


def blend(chain):
    """Weights along a vertical chain: [(bone, z where it takes over from the one before, softness)], top first."""
    def f(co):
        w, left = {}, 1
        for bone, z, soft in reversed(chain[1:]):
            t = min(1, max(0, (z + soft - co.z) / (2 * soft)))
            t = t * t * (3 - 2 * t)
            w[bone] = left * t
            left *= 1 - t
        w[chain[0][0]] = left
        return w
    return f


def person():
    rig = skeleton('person')
    solid = lambda b: (lambda co: {b: 1})
    m = Mesh()
    m.skin = blend([('chest', 9, 1), ('spine', 1.21, .07), ('pelvis', 1.05, .06)])
    m.tube([(.90, 0, .006, .150, .112), (.94, 0, .006, .176, .132), (1.0, 0, .004, .170, .128), (1.08, 0, .0, .160, .118), (1.18, 0, -.004, .170, .124), (1.29, 0, -.006, .188, .132), (1.38, 0, .002, .182, .120), (1.435, 0, .008, .125, .092), (1.47, 0, .010, .072, .070)], 'cloth_jacket', 28, 2.35, 4, .012)
    m.tube([(.885, 0, .006, .156, .118), (.93, 0, .006, .180, .136), (.955, 0, .006, .179, .135)], 'cloth_trim', 28, 2.35, 2)
    m.skin = blend([('chest', 9, 1), ('spine', 1.2, .05)])
    m.box(0, -.128, 1.08, .012, .016, .33, 'paint_steel', .002)
    for s in (-1, 1):
        m.box(s * .09, -.126, 1.235, .085, .022, .10, 'cloth_jacket', .008); m.box(s * .09, -.138, 1.31, .09, .012, .022, 'cloth_trim', .003)
        m.loft([[(s * x + k, y, z) for x, y, z in ((.088, -.142, 1.16), (.094, -.128, 1.36), (.098, .0, 1.44), (.094, .124, 1.36), (.09, .134, 1.16), (.09, .115, 1.16), (.094, .10, 1.34), (.098, 0, 1.418), (.094, -.108, 1.34), (.088, -.122, 1.16))] for k in (-.016, .016)], 'paint_black')
    m.skin = solid('chest')
    m.box(-.09, -.146, 1.262, .03, .008, .03, 'cloth_trim', 0)
    m.tube([(1.41, 0, .012, .098, .092), (1.455, 0, .014, .088, .086), (1.50, 0, .018, .094, .092)], 'cloth_trim', 24, 2.1, 3)
    m.tube([(1.36, 0, .13, .10, .03), (1.42, 0, .125, .125, .05), (1.475, 0, .105, .115, .055), (1.50, 0, .095, .085, .035)], 'cloth_jacket', 22, 2.2, 4)  # hood lying on the back
    m.box(0, .165, 1.10, .20, .075, .25, 'paint_dark', .03, segs=3); m.box(0, .207, 1.14, .13, .018, .16, 'cloth_trim', .012); m.box(0, .218, 1.19, .09, .006, .02, 'glow_pink', 0)
    for s in (-1, 1):
        m.box(s * .083, .206, 1.12, .012, .01, .2, 'cloth_trim', 0)
    m.skin = solid('pelvis')
    m.box(.165, .03, .86, .05, .12, .13, 'cloth_pants', .014, segs=2); m.box(-.17, .02, .88, .035, .08, .10, 'paint_dark', .01); m.box(-.189, .02, .92, .006, .05, .03, 'paint_yellow', 0)
    m.tube([(.80, 0, .008, .125, .098), (.86, 0, .010, .160, .124), (.93, 0, .008, .160, .120)], 'cloth_pants', 24, 2.3, 3)
    # legs and arms are single tubes, so elbows and knees bend instead of coming apart
    for s, k in ((1, 'l'), (-1, 'r')):
        x = s * .095
        m.skin = blend([('pelvis', 9, 1), (f'leg_{k}', .915, .055), (f'shin_{k}', .505, .06)])
        m.tube([(.09, x, .014, .062, .068), (.17, x, .014, .064, .070), (.28, x, .020, .066, .074), (.40, x, .014, .063, .069), (.46, x, .004, .066, .072), (.505, x, -.002, .067, .074), (.56, x, .0, .070, .078), (.70, x, .002, .080, .090), (.82, x, .004, .086, .101), (.92, x * .93, .006, .080, .104)], 'cloth_pants', 20, 2.25, 4, .016)
        m.skin = solid(f'leg_{k}')
        m.box(x + s * .083, .006, .64, .032, .12, .15, 'cloth_pants', .012, segs=2); m.box(x + s * .099, .006, .755, .012, .125, .035, 'cloth_trim', .004)
        m.skin = solid(f'shin_{k}')
        m.loft([[(x + a, -.064 - q, .505 + b) for a, b in ((-.040, -.075), (.040, -.075), (.052, 0), (.036, .06), (-.036, .06), (-.052, 0))] for q in (-.01, .022)], 'paint_dark', bevel=.008)
        m.tube([(.075, x, .012, .056, .064), (.12, x, .012, .062, .070), (.20, x, .014, .070, .078), (.255, x, .016, .074, .082)], 'cloth_boot', 20, 2.3, 3)
        m.box(x, -.066, .225, .06, .02, .03, 'cloth_trim', .004)
        m.skin = solid(f'foot_{k}')
        m.loft([[(x + a * w, y, z0 + (b + 1) * .5 * h) for a, b in ((-1, -1), (1, -1), (1, .3), (.6, 1), (-.6, 1), (-1, .3))] for y, w, z0, h in ((.088, .040, .012, .10), (.04, .050, .012, .13), (-.05, .053, .012, .105), (-.125, .052, .012, .072), (-.165, .036, .014, .05))], 'cloth_boot', bevel=.01, segs=2)
        m.box(x, -.038, 0, .108, .27, .022, 'paint_black', .008); m.box(x, .094, .012, .07, .006, .012, 'cloth_trim', 0)
        x = s * .19
        m.skin = blend([('chest', 9, 1), (f'arm_{k}', 1.425, .05), (f'fore_{k}', 1.125, .055)])
        m.tube([(.885, x, .002, .037, .040), (.95, x, .004, .044, .047), (1.04, x, .008, .050, .053), (1.125, x, .010, .052, .056), (1.22, x, .008, .056, .061), (1.33, x, .006, .064, .070), (1.40, x * .97, .006, .066, .076), (1.45, x * .82, .008, .045, .060)], 'cloth_jacket', 18, 2.2, 5, .02)
        m.skin = solid(f'arm_{k}')
        m.box(x + s * .058, .006, 1.27, .016, .075, .07, 'cloth_trim', .006); m.box(x + s * .067, .006, 1.285, .006, .05, .04, 'cloth_trim' if s > 0 else 'glow_pink', 0)
        m.skin = solid(f'fore_{k}')
        m.tube([(.872, x, .002, .041, .044), (.90, x, .002, .045, .048), (.925, x, .003, .043, .046)], 'cloth_trim', 18, 2.2, 2)
        if s > 0:
            m.box(x + .052, .003, .945, .014, .062, .09, 'paint_dark', .006); m.box(x + .060, .003, .955, .004, .048, .07, 'band_e', 0)
        # hand: palm faces inward, fingers down
        m.skin = blend([(f'fore_{k}', 9, 1), (f'hand_{k}', .872, .014)])
        m.tube([(.775, x, -.004, .014, .040), (.80, x, -.004, .0155, .043), (.835, x, -.002, .0165, .040), (.865, x, 0, .021, .029), (.89, x, .002, .027, .031)], 'cloth_glove', 14, 2.6, 3)
        m.skin = solid(f'hand_{k}'); m.box(x + s * .0155, -.004, .79, .006, .058, .035, 'paint_dark', .002)
        m.skin = blend([(f'hand_{k}', 9, 1), (f'fing_{k}', .776, .012)])
        for q, (y, l) in enumerate(((-.034, .070), (-.013, .080), (.008, .074), (.028, .058))):
            m.tube([(.776 - l, x, y, .0065, .0075), (.776 - l * .85, x, y, .009, .0095), (.776 - l * .4, x, y, .0095, .0102), (.785, x, y, .0105, .0105)], 'cloth_glove', 8, 2, 2)
        m.skin = solid(f'thumb_{k}')
        m.cyl((x - s * .010, -.034, .838), (x - s * .016, -.058, .800), .0115, 'cloth_glove', 9, .0105); m.cyl((x - s * .016, -.058, .800), (x - s * .017, -.064, .768), .0105, 'cloth_glove', 9, .008); m.ball((x - s * .016, -.058, .800), .0108, 'cloth_glove', 9)
    m.finish('person_body', rig=rig)

    def head(name, f, neck=True):
        m = Mesh(); m.skin = solid('head')
        if neck:
            m.skin = blend([('head', 9, 1), ('chest', 1.475, .025)]); m.tube([(1.44, 0, .012, .056, .058), (1.50, 0, .008, .051, .054), (1.56, 0, -.002, .054, .060)], 'cloth_skin', 16, 2, 3); m.skin = solid('head')
        f(m); m.finish(name, rig=rig)

    def face(m):
        m.tube([(1.535, 0, -.040, .030, .034), (1.555, 0, -.032, .052, .062), (1.60, 0, -.018, .066, .084), (1.655, 0, -.006, .074, .096), (1.71, 0, .0, .076, .099), (1.755, 0, .004, .066, .086), (1.785, 0, .006, .040, .054), (1.795, 0, .006, .012, .016)], 'cloth_skin', 22, 2.1, 3)
        m.loft([[(a, b, z) for a, b in ((-w, -.100), (w, -.100), (w * .55, -.100 - d), (-w * .55, -.100 - d))] for z, w, d in ((1.622, .015, .016), (1.638, .013, .018), (1.668, .007, .006))], 'cloth_skin', bevel=.003)
        for s in (-1, 1):
            m.ball((s * .078, .008, 1.655), (.010, .020, .030), 'cloth_skin', 10)

    def visor(m, mat='glow_cyan'):
        m.ball((0, -.006, 1.672), (.083, .106, .034), 'paint_glass', 28, lambda c: c.y < .05 and abs(c.z) < .72); m.box(0, -.110, 1.690, .10, .006, .006, mat, 0)
        for s in (-1, 1):
            m.box(s * .080, .012, 1.662, .010, .055, .022, 'paint_dark', .004)

    def mask(m):
        m.ball((0, -.022, 1.592), (.066, .092, .052), 'paint_dark', 24, lambda c: c.y < .25)
        for s in (-1, 1):
            m.cyl((s * .036, -.088, 1.578), (s * .050, -.116, 1.572), .020, 'paint_dark', 14, bevel=.004); m.cyl((s * .050, -.116, 1.572), (s * .051, -.118, 1.572), .013, 'glow_pink', 14)

    def crop(m):  # shaved sides, long swept top
        m.ball((0, .012, 1.690), (.0815, .102, .108), 'cloth_hair', 24, lambda c: c.z > .05 and (c.y > -.55 or c.z > .62))
        for k in range(9):  # combed back in soft locks
            x = (k - 4) * .0145
            m.ball((x * 1.05, -.006 + abs(x) * .3, 1.776 - x * x * 7), (.0125, .092, .032), 'cloth_hair', 12)

    def hood(m):
        m.ball((0, .020, 1.672), (.108, .128, .140), 'cloth_jacket', 28, lambda c: c.y > -.52 or c.z > .80)
        m.tube([(1.47, 0, .022, .092, .092), (1.53, 0, .024, .098, .108), (1.58, 0, .028, .100, .112)], 'cloth_jacket', 24, 2.1, 3)

    def helmet(m):
        m.ball((0, .008, 1.668), (.122, .142, .138), 'paint_body', 30, lambda c: c.y > -.62 or c.z > .52 or c.z < -.42)
        m.ball((0, .002, 1.665), (.115, .137, .118), 'paint_glass', 30, lambda c: c.y < .1); m.box(0, .02, 1.795, .035, .2, .016, 'paint_accent', .006); m.box(0, -.128, 1.560, .08, .012, .012, 'cloth_trim', 0)

    def cap(m):
        m.ball((0, .010, 1.700), (.084, .106, .098), 'cloth_trim', 24, lambda c: c.z > -.02); m.box(0, -.128, 1.692, .13, .10, .010, 'cloth_trim', .004, tilt=(rad(10), 0)); m.ball((0, .02, 1.665), (.078, .092, .06), 'cloth_hair', 18, lambda c: c.y > .1)
    def phones(m):  # foam headphones
        arc = [(cos(t) * .099, .012, 1.672 + sin(t) * .137) for t in (pi * k / 14 for k in range(15))]
        for a, b in zip(arc, arc[1:]):
            m.cyl(a, b, .0055, 'paint_steel', 8)
        for s in (-1, 1):
            m.cyl((s * .080, .012, 1.662), (s * .106, .012, 1.662), .034, 'band_c', 18, bevel=.008); m.cyl((s * .106, .012, 1.662), (s * .112, .012, 1.662), .022, 'paint_dark', 14)
    head('head_crop', lambda m: (face(m), visor(m), phones(m), crop(m))); head('head_hood', lambda m: (face(m), visor(m, 'glow_pink'), hood(m)))
    head('head_cap', lambda m: (face(m), visor(m, 'paint_steel'), cap(m))); head('head_helmet', helmet)


def android():
    rig = skeleton('android')
    m = Mesh()
    on = lambda b: setattr(m, 'skin', lambda co: {b: 1})
    on('pelvis'); m.tube([(.87, 0, 0, .10, .09), (.93, 0, 0, .145, .11), (1.0, 0, 0, .12, .10)], 'suit_shell', 20, 2.6, 3); m.cyl((0, 0, .98), (0, 0, 1.12), .07, 'suit_joint', 16)
    on('spine'); m.cyl((0, 0, 1.05), (0, 0, 1.24), .085, 'suit_joint', 18)
    for z in (1.08, 1.13, 1.18):
        m.cyl((0, 0, z), (0, 0, z + .025), .098, 'paint_steel', 18)
    on('chest'); m.tube([(1.19, 0, 0, .11, .10), (1.25, 0, -.004, .165, .125), (1.35, 0, -.006, .185, .135), (1.42, 0, 0, .15, .11), (1.45, 0, 0, .07, .07)], 'suit_shell', 24, 2.8, 4)
    m.box(0, -.125, 1.27, .13, .03, .09, 'suit_joint', .012); m.cyl((0, -.135, 1.315), (0, -.146, 1.315), .032, 'glow_cyan', 20); m.box(0, .13, 1.22, .2, .06, .18, 'suit_joint', .02); m.box(0, .163, 1.27, .1, .008, .03, 'glow_amber', 0)
    m.cyl((0, 0, 1.44), (0, 0, 1.54), .036, 'suit_joint', 14)
    on('head'); m.tube([(1.52, 0, -.01, .045, .055), (1.57, 0, -.01, .072, .088), (1.66, 0, -.002, .082, .102), (1.73, 0, .004, .072, .092), (1.765, 0, .006, .03, .04)], 'suit_shell', 24, 2.4, 3)
    m.ball((0, -.012, 1.65), (.076, .100, .040), 'paint_glass', 24, lambda c: c.y < 0); m.box(0, -.111, 1.645, .09, .006, .012, 'glow_cyan', 0)
    for s, k in ((1, 'l'), (-1, 'r')):
        x = s * .19
        m.cyl((s * .085, .012, 1.65), (s * .096, .012, 1.65), .03, 'suit_joint', 16)
        on(f'arm_{k}'); m.ball((x, .005, 1.405), .062, 'suit_joint', 16); m.tube([(1.16, x, .008, .038, .042), (1.22, x, .006, .050, .054), (1.36, x, .005, .056, .062), (1.44, x, .005, .046, .05)], 'suit_shell', 16, 2.6, 3)
        on(f'fore_{k}'); m.ball((x, .01, 1.125), .046, 'suit_joint', 14); m.tube([(.885, x, .002, .034, .036), (.95, x, .004, .044, .048), (1.07, x, .008, .046, .050), (1.095, x, .009, .036, .04)], 'suit_shell', 16, 2.6, 3); m.box(x + s * .044, .006, .97, .008, .02, .08, 'glow_cyan', 0)
        on(f'hand_{k}'); m.cyl((x, 0, .862), (x, 0, .892), .026, 'suit_joint', 12); m.box(x, -.003, .778, .030, .080, .085, 'suit_shell', .010, segs=2)
        on(f'fing_{k}')
        for y in (-.030, -.003, .024):
            m.box(x, y, .705, .018, .019, .078, 'suit_joint', .005)
        on(f'thumb_{k}'); m.cyl((x - s * .010, -.036, .836), (x - s * .017, -.062, .775), .011, 'suit_joint', 8)
        x = s * .095
        on(f'leg_{k}'); m.ball((x, 0, .925), .07, 'suit_joint', 16); m.tube([(.55, x, .002, .048, .054), (.62, x, .002, .062, .070), (.80, x, .002, .074, .088), (.90, x, .002, .062, .074)], 'suit_shell', 18, 2.6, 3)
        on(f'shin_{k}'); m.cyl((x - .055, .004, .505), (x + .055, .004, .505), .048, 'suit_joint', 18); m.tube([(.11, x, .012, .036, .042), (.20, x, .014, .046, .054), (.36, x, .012, .056, .066), (.46, x, .006, .048, .056)], 'suit_shell', 18, 2.6, 3); m.box(x, -.052, .25, .02, .012, .14, 'glow_cyan', 0)
        on(f'foot_{k}'); m.ball((x, .012, .088), .042, 'suit_joint', 12); m.box(x, -.035, 0, .1, .25, .055, 'suit_shell', .02, segs=2); m.box(x, -.02, .05, .07, .14, .03, 'suit_joint', .01)
    m.finish('android_body', rig=rig)


# ---------------------------------------------------------------- lightmaps
RANGE = 3.0


def unwrap(objs):
    for o in scene.objects:
        o.select_set(False)
    for o in objs:
        lm = o.data.uv_layers.new(name='lm')
        o.data.uv_layers.active = lm
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=rad(60), island_margin=.0008, area_weight=0, margin_method='FRACTION')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0008, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        o.data.uv_layers.active_index = 0


def bake(name, objs, size, samples, spots=(), near=(), day=False):
    """Night is the lamps under a dark sky. Day is sun and sky with every lamp off; gfx.js mixes the two by the clock."""
    for o in scene.objects:
        o.select_set(o in objs)
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers['lm']
    bpy.context.view_layer.objects.active = objs[0]
    for n, (_, _, _, emit) in MATS.items():
        if emit and n.startswith('glow'):
            bpy.data.materials[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0 if day else emit
    sun.data.energy = 7.5 if day else 0
    scene.render.engine = 'CYCLES'
    c = scene.cycles
    c.samples, c.max_bounces, c.diffuse_bounces, c.sample_clamp_indirect = samples, 5, 4, 6
    w = scene.world = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value, w.node_tree.nodes['Background'].inputs[1].default_value = ((.42, .60, 1, 1), 1.15) if day else ((.22, .36, .85, 1), .16)
    lamps = []
    for loc, power, col, r in spots:
        l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'POINT'))
        l.data.energy, l.data.color, l.data.shadow_soft_size, l.location = power, col, r, loc
        scene.collection.objects.link(l)
        lamps.append(l)
    for o in scene.objects:
        o.hide_render = o.type == 'MESH' and o not in objs and o not in near
    nt = bpy.data.materials['decal'].node_tree  # paint casts no shadow on what it is painted on
    end = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); skin = end.inputs[0].links[0].from_socket
    ray, any_, mix, clear = (nt.nodes.new('ShaderNode' + n) for n in ('LightPath', 'Math', 'MixShader', 'BsdfTransparent'))
    any_.operation = 'MAXIMUM'
    for a, b_ in ((ray.outputs['Is Shadow Ray'], any_.inputs[0]), (ray.outputs['Is Diffuse Ray'], any_.inputs[1]), (any_.outputs[0], mix.inputs[0]), (skin, mix.inputs[1]), (clear.outputs[0], mix.inputs[2]), (mix.outputs[0], end.inputs[0])):
        nt.links.new(a, b_)
    img = bpy.data.images.new('lm', size, size, float_buffer=True)
    for m in bpy.data.materials:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        m.node_tree.nodes.active = t
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=4)
    px = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(px)
    for n in (ray, any_, mix, clear):
        nt.nodes.remove(n)
    nt.links.new(skin, end.inputs[0])
    print('baked', name, 'mean', px.reshape(-1, 4)[:, :3].mean(), 'p99', np.percentile(px, 99), flush=True)
    img.pack()
    scene.use_nodes = True
    ct = scene.node_tree
    ct.nodes.clear()
    i, dn, mul, out = (ct.nodes.new('CompositorNode' + n) for n in ('Image', 'Denoise', 'MixRGB', 'Composite'))
    mul.blend_type, mul.inputs[2].default_value = 'MULTIPLY', (1 / RANGE, 1 / RANGE, 1 / RANGE, 1)
    i.image = img
    ct.links.new(i.outputs[0], dn.inputs[0]); ct.links.new(dn.outputs[0], mul.inputs[1]); ct.links.new(mul.outputs[0], out.inputs[0])
    if not scene.camera:
        scene.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        scene.collection.objects.link(scene.camera)
    for o in scene.objects:
        o.hide_render = True
    r = scene.render
    r.resolution_x = r.resolution_y = size
    c.samples = 1
    scene.view_settings.view_transform = 'Standard'
    r.image_settings.file_format, r.image_settings.quality, r.filepath = 'WEBP', 92, f'{OUT}/light_{name}.webp'
    bpy.ops.render.render(write_still=True)
    scene.use_nodes = False
    for m in bpy.data.materials:
        m.node_tree.nodes.remove(m.node_tree.nodes.active)
    for l in lamps:
        bpy.data.objects.remove(l)
    for o in objs:
        o.data.uv_layers.active_index = 0


b, small = base(), dress()
r = rooms(); racks = [rack(i) for i in range(len(RACKS))]; upper = [*r[:-2], level(), roof(), lid(), sign(), hall(), *racks, *r[-2:]]
for i, o in enumerate(upper):  # far apart, so rooms don't light each other
    o.location.x = 100 + i * 40
r[-2].location.x, r[-1].location.x = 100, 180  # the riser and the sill, lit by the empty room and the lounge they stand in
for f in (city, car, props, goods, lift, vehicles, person, android):
    f()
if 'nobake' not in FLAGS:
    q = 'quick' in FLAGS
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); scene.collection.objects.link(sun)
    sun.data.energy, sun.data.color, sun.data.angle = 7.5, (1, .93, .80), rad(1.2); sun.rotation_euler = Vector((.30, .80, -.50)).to_track_quat('-Z', 'Y').to_euler()
    lamps = [((16.6, 6.6, 2.3), 110, (1, .74, .46), .3), ((-9.6, -5.7 - FRONT, 5.8), 130, (.72, .87, 1), .2), ((13.2, -5.7 - FRONT, 5.8), 130, (.72, .87, 1), .2), ((10.5, 6.9, 3.4), 50, (.45, .8, 1), .1), ((-10.5, .2, 7.5), 40, (.5, .65, 1), .2), ((-10.2, 3.5, 3.4), 40, (1, .55, .28), .1)]
    lamps += [((x, y, 2.85), 19, (.88, .94, 1), .12) for x in (-5.2, -1.8, 1.7, 5.3) for y in LAMPS]
    for g in ([b], [small], upper):
        unwrap(g)
    tint = [(.85, .93, 1), (.6, .74, 1), (1, .84, .68), (.88, .94, 1), (.55, .85, 1), (1, .88, .74)]
    indoor = [((100 + i * 40 + dx, y, z), pw, c, .12) for i, c in enumerate(tint) for dx, y, z, pw, c in ((0, 2.0, 2.9, 74, c), (-1.2, 4.6, 2.7, 34, c))]
    at = lambda o, x, y, z, pw, c=(.9, .95, 1): ((o.location.x + x, y, z), pw, c, .2)
    indoor += [at(upper[10], x, y, 3.3, 46) for x in (-5.2, -1.8, 1.7, 5.2) for y in (3.4, .2, -3.0, -5.6, -8.4)]
    indoor += [at(upper[6], x, -2.65, 2.7, 40) for x in (-4.72, 0, 4.72)]
    for k, o in enumerate(racks):
        w = RACKS[k][2] * 1.1; indoor += [at(o, w * .25, -2.0, 2.6, 40, (.6, .88, 1) if k == 5 else (1, .93, .84)), at(o, w * .75, -1.2, 3.9, 34)]
    size, few = (1024, 16) if q else (2048, 40)  # everything upstairs shares one map, so that one is bigger
    for day in (0, 1):
        for name, objs, spots, near in (('base', [b], lamps, [small]), ('dress', [small], lamps, [b]), ('upper', upper, indoor, ())):
            bake(name + '_day' * day, objs, (1024 if day else size) * (3 if name == 'upper' else 2) // 2, few, () if day else spots, near, day)
for o in upper:
    o.location.x = 0
if scene.camera:
    bpy.data.objects.remove(scene.camera)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/world.glb', export_format='GLB', export_apply=False, export_animations=False, export_yup=True, export_image_format='NONE', export_extras=False, export_cameras=False, export_lights=False, export_skins=True, export_influence_nb=4)
print('done', flush=True)
