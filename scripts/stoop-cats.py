"""Blender 4.3 · blender -b --factory-startup --python scripts/stoop-cats.py

Roar and Stripes. Build in the fighter's local millimetres (+X nose, +Y up).
The color panels are baked into their existing head draw at game startup.
"""
import json
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
cats = [[], []]
ink, cream, ivory, rust = 0x211828, 0xffebbd, 0xfff9e6, 0x913d24


def sculpt(color, points):
    """Cut each volume from a cloud of control points, then bake outward faces."""
    mesh = bmesh.new()
    for p in points:
        mesh.verts.new(tuple(round(v) for v in p))
    bmesh.ops.convex_hull(mesh, input=mesh.verts[:])
    bmesh.ops.delete(mesh, geom=[v for v in mesh.verts if not v.link_faces], context="VERTS")
    bmesh.ops.triangulate(mesh, faces=mesh.faces[:])
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    mesh.verts.index_update()
    assert all(e.is_manifold for e in mesh.edges)
    assert all(f.calc_area() > 0 for f in mesh.faces)
    parts.append([color, [int(c) for v in mesh.verts for c in v.co],
                  [v.index for f in mesh.faces for v in f.verts]])
    mesh.free()


def mass(color, rings, n=10):
    # Horizontal slices of the skull, muzzle, ears and muzzle pads.
    sculpt(color, [(x + d * math.cos(i*math.tau/n), y, z + w * math.sin(i*math.tau/n))
                   for x, y, z, d, w in rings for i in range(n)])


def oval(color, x, y, z, d, h, w, n=8):
    mass(color, [(x, y+h*a, z, d*r, w*r) for a, r in
                 [(-.96, .28), (-.57, .85), (0, 1), (.57, .85), (.96, .28)]], n)


def lock(color, a, b, c, size, flat=1):
    """Taper from root to a swept tip. Flatten the cross section for stripes."""
    axis = (Vector(c) - Vector(a)).normalized()
    tangent = axis.cross(Vector((1, 0, 0)) if abs(axis.x) < .8 else Vector((0, 1, 0))).normalized()
    bitangent = axis.cross(tangent)
    sculpt(color, [c] + [Vector(point) + size*r*(tangent*math.cos(i*math.tau/7)
                     + bitangent*flat*math.sin(i*math.tau/7))
                     for point, r in ((a, .8), (b, 1)) for i in range(7)])


for tiger, parts in enumerate(cats):
    fur = 0xfe851d if tiger else 0xffb536
    bridge = 0xffb33c if tiger else 0xffcc62
    eye = 0x36e1de if tiger else 0xffb52a
    mass(fur, [(24, 23, 0, 67, 67), (18, 76, 0, 112, 110),
               (0, 153, 0, 132, 139), (0, 230, 0, 133, 134),
               (-6, 275, 0, 110, 118), (-18, 310, 0, 73, 78),
               (-29, 321, 0, 37, 44)], 16)

    # The lion has two ranks of sweeping copper locks and a crest.
    if not tiger:
        mass(0x973d22, [(-64, -29, 0, 58, 60), (-81, 44, 0, 102, 151),
                        (-70, 173, 0, 123, 183), (-69, 277, 0, 117, 169),
                        (-40, 337, 0, 91, 123), (-49, 364, 0, 62, 72)], 14)
        for i in range(-2, 3):
            lock((0xbb4818, 0xdf6719, 0xf68222)[2-abs(i)], (47, 257, i*41),
                 (32, 311-abs(i)*6, i*47), (-90, 391-abs(i)*18, i*58), 51)
        for i in range(3):
            lock([0xb9461c, 0x96331b, 0x70212a][i], (-126, 272-90*i, 0),
                 (-163, 232-90*i, 0), (-193, 121-82*i, 0), 64)
        lock(0x96331b, (60, 56, 0), (68, 8, 0), (39, -57, 0), 58)

    # Chin, lip line, nasal bridge. A dark triangular nose with a warm ridge.
    oval(cream, 121, 49, 0, 72, 37, 73, 10)
    oval(ink, 137, 74, 0, 67, 22, 81, 10)
    mass(bridge, [(150, 112, 0, 48, 50), (150, 148, 0, 60, 47),
                  (129, 191, 0, 23, 29), (115, 230, 0, 16, 24)])
    mass(ink, [(208, 108, 0, 10, 5), (211, 138, 0, 23, 43),
               (209, 151, 0, 18, 38), (200, 157, 0, 13, 25)], 8)
    oval(0xbc6451, 225, 147, 0, 8, 6, 27)
    for s in (-1, 1):
        if not tiger:
            for i in range(4):
                y = 271-67*i
                lock([0xe9711b, 0xc85316, 0xa83f1b, 0x7b3025][i],
                     (-26, y, s*118), (-92, y-9, s*138), (-222, y-25-28*i, s*96), 68)
                lock([0xb5461b, 0xe86b1b, 0xbd4119, 0x973119][i],
                     (13, y, s*104), (3, y-23, s*143), (-45, y-118, s*(199-i*24)), 54)
        # Round pinnae with a dark cuff, a curved inner pad and a pale tuft.
        mass(ink if tiger else rust, [(-12, 228, 105*s, 44, 42), (-25, 294, 137*s, 45, 52),
                                      (-30, 344, 142*s, 32, 43), (-34, 363, 142*s, 18, 23)])
        oval(0xef995f, 6, 309, 144*s, 20, 39, 32)
        lock(cream, (12, 262, 118*s), (27, 277, 132*s), (21, 316, 156*s), 22)
        # Cheek fans, swept well away from the jaw.
        for i in range(3):
            lock(ivory if tiger else (fur, bridge, cream)[i],
                 (74, 155-33*i, 84*s), (45, 135-34*i, 113*s),
                 (-34, 132-54*i, (186-17*i)*s), 41)
        # Two short canine tips tuck into the lip under the whisker pads.
        mass(ivory, [(197, 55, 53*s, 2, 2), (191, 77, 52*s, 10, 10),
                     (189, 89, 52*s, 10, 10)], 7)
        if tiger:
            # Black tapered markings across the temples, ruff and crown.
            for i in range(3):
                lock(ink, (-60+35*i, 218-26*i, 118*s), (-23+35*i, 210-30*i, 135*s),
                     (25+35*i, 169-27*i, (148-12*i)*s), 13)
            lock(ink, (-65, 254, 114*s), (7, 253, 130*s), (74, 231, 109*s), 15)
            lock(ink, (30, 296, 85*s), (73, 273, 81*s), (122, 244, 31*s), 13)
            lock(ink, (-102, 285, 61*s), (-86, 245, 105*s), (-85, 175, 121*s), 17)
            lock(ink, (-126, 228, 28*s), (-119, 204, 63*s), (-76, 161, 127*s), 17)
            lock(ink, (-129, 145, 12*s), (-110, 136, 80*s), (-51, 116, 139*s), 17)
            lock(ink, (-89, 83, 39*s), (-66, 84, 94*s), (-45, 59, 109*s), 13)
            lock(ink, (-37, 234, 133*s), (-2, 211, 141*s), (56, 169, 130*s), 13)
            lock(ink, (-26, 315, 32*s), (24, 313, 38*s), (81, 284, 5*s), 14)

        # Dark, sharply raked lids in a pale orbit. The pupil looks forward.
        oval(ivory if tiger else bridge, 98, 186, 77*s, 32, 44, 42)
        oval(ink, 114, 184, 73*s, 30, 28, 37)
        oval(ivory, 122, 183, 74*s, 24, 19, 31)
        oval(eye, 134, 185, 73*s, 15, 19, 21)
        oval(ink, 144, 184, 76*s, 8, 16, 12)
        oval(ivory, 149, 191, 83*s, 4, 5, 5, 6)
        lock(ink if tiger else 0x51202a, (145, 197, 28*s), (119, 211, 82*s),
             (52, 236, 144*s), 20)
        lock(ink, (118, 183, 91*s), (104, 188, 103*s), (61, 207, 128*s), 9)
        oval(ivory if tiger else cream, 162, 109, 45*s, 57, 47, 57, 10)
        for x, y, z in [(206, 118, 79), (186, 110, 97), (196, 99, 86)]:
            oval(rust if not tiger else ink, x, y, z*s, 4, 4, 4, 5)

    if tiger:
        lock(ink, (77, 279, 0), (102, 263, 0), (139, 210, 0), 15)
    else:
        lock(0xb44a18, (20, 312, 0), (81, 304, 0), (134, 251, -23), 40)

output = Path(__file__).resolve().parents[1] / "lib" / "stoop-cats.json"
output.write_text(json.dumps(cats, separators=(",", ":")) + "\n")
print(output.name, output.stat().st_size, "bytes", [sum(len(f)//3 for _, _, f in cat) for cat in cats])
