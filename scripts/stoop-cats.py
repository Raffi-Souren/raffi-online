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


def facet(side, color, points, depth=16):
    """A sculpted wedge; tuck its inner plane back into the cheek."""
    sculpt(color, [(x-d, y, (z-.65*d)*side) for x, y, z in points for d in (0, depth)])


def glare(side, tiger, eye):
    # Layer the eye into an oblique almond, with an upper lid cutting across
    # the iris. Keep the bridge end low, leaving a catchlight facing forward.
    def patch(color, *points):
        facet(side, color, points)

    patch(ivory if tiger else 0xffcf69,
          (131, 192, 38), (110, 216, 92), (57, 215, 129),
          (89, 169, 115), (120, 142, 88), (133, 151, 51))
    patch(ink, (147, 184, 38), (124, 204, 87), (59, 209, 131),
          (108, 165, 112), (131, 156, 84), (142, 161, 58))
    patch(0xffedc0, (150, 179, 48), (120, 191, 100), (91, 191, 117),
          (116, 173, 104), (133, 164, 80), (148, 172, 57))
    oval(eye, 130, 179, 82*side, 15, 17, 19)
    oval(ink, 137, 181, 84*side, 9, 14, 7)
    oval(ivory, 144, 184, 87*side, 4, 4, 4, 5)
    patch(ink if tiger else 0x401528, (153, 173, 39), (146, 190, 86),
          (109, 202, 120), (37, 230, 153), (94, 228, 115), (139, 208, 54))
    patch(0xf77a13 if tiger else 0xe78417, (144, 190, 22), (126, 227, 67),
          (72, 251, 132), (102, 220, 119), (139, 210, 71))
    patch(0xffc664 if tiger else 0xffde83, (142, 203, 36), (123, 225, 77),
          (88, 235, 126), (125, 217, 82))


for tiger, parts in enumerate(cats):
    fur = 0xf47716 if tiger else 0xf5a029
    bridge = 0xffa330 if tiger else 0xffbf53
    eye = 0x21fced if tiger else 0xffb51b
    mass(fur, [(24, 23, 0, 67, 67), (18, 76, 0, 112, 110),
               (0, 153, 0, 132, 139), (0, 230, 0, 133, 134),
               (-6, 275, 0, 110, 118), (-18, 310, 0, 73, 78),
               (-29, 321, 0, 37, 44)], 16)

    # Layer the mane in waves of copper, with a darker undercoat.
    if not tiger:
        mass(0x61202c, [(-64, -29, 0, 58, 60), (-81, 44, 0, 102, 151),
                        (-70, 173, 0, 123, 183), (-69, 277, 0, 117, 169),
                        (-40, 337, 0, 91, 123), (-49, 364, 0, 62, 72)], 14)
        for i in range(-2, 3):
            lock((0x962a1b, 0xcb471c, 0xf47623)[2-abs(i)], (47, 257, i*41),
                 (32, 311-abs(i)*6, i*47), (-117, 396-abs(i)*15, i*68), 51)
        for i in range(3):
            lock([0xb9461c, 0x96331b, 0x70212a][i], (-126, 272-90*i, 0),
                 (-163, 232-90*i, 0), (-193, 121-82*i, 0), 64)
        for i in (-1, 0, 1):
            lock(0xb3431d if i else 0xd45519, (-47, 312, 62*i),
                 (-132, 302, 66*i), (-211, 240-abs(i)*25, 84*i), 47)
        lock(0x96331b, (60, 56, 0), (68, 8, 0), (39, -57, 0), 58)

    # Chin, lip line, nasal bridge. A dark triangular nose with a warm ridge.
    mass(cream, [(121, 12, 0, 43, 51), (128, 27, 0, 60, 77),
                 (133, 53, 0, 67, 79), (125, 78, 0, 65, 82)], 10)
    oval(ink, 137, 73, 0, 71, 21, 88, 10)
    mass(bridge, [(150, 112, 0, 48, 50), (150, 148, 0, 60, 47),
                  (129, 191, 0, 23, 29), (115, 230, 0, 16, 24)])
    mass(ink, [(208, 108, 0, 10, 5), (211, 138, 0, 23, 43),
               (209, 151, 0, 18, 38), (200, 157, 0, 13, 25)], 8)
    oval(0xbc6451, 225, 147, 0, 8, 6, 27)
    for s in (-1, 1):
        if not tiger:
            for i in range(4):
                y = 271-67*i
                lock([0xeb651a, 0xd24819, 0x99271e, 0x5a1525][i],
                     (-26, y, s*118), (-92, y-9, s*138), (-222, y-25-28*i, s*96), 68)
                lock([0xad2e14, 0xe46218, 0xba391d, 0x862220][i],
                     (13, y, s*104), (3, y-23, s*143), (-45, y-118, s*(199-i*24)), 54)
                lock([0xffa331, 0xff821b, 0xdc521b, 0xa93718][i],
                     (-18, y-16, s*156), (-59, y-8, s*188), (-180, y-37-15*i, s*148), 23)
        else:
            # Short swept guard hairs at the nape and jaw. Indigo undercoat
            # breaks the outline of the orange face and ivory whisker fan.
            for i in range(3):
                y = 209-56*i
                lock(ink, (-5, y, s*110), (-64, y-7, s*119), (-146, y-28-22*i, s*109), 46)
                lock([0xf16b10, 0xe45114, 0xc53812][i], (5, y, s*111), (-38, y-15, s*137),
                     (-132, y-47-22*i, s*127), 39)
        # Flatten the ears against the skull as the fighter looks ahead.
        mass(ink if tiger else rust, [(-12, 228, 105*s, 44, 42), (-25, 294, 137*s, 45, 52),
                                      (-52, 323, 151*s, 32, 43), (-64, 346, 160*s, 19, 25)])
        oval(0xb4553d, -6, 295, 150*s, 22, 33, 34)
        lock(cream, (12, 262, 118*s), (27, 277, 132*s), (21, 316, 156*s), 22)
        if s == 1:
            # A matched pair of brass ear cuffs on the outer helix.
            for i in range(2):
                x, y, z = -50+16*i, 320-18*i, 180-4*i
                mass(0xffbd34, [(x-5, y+8, z, 24, 13), (x, y, z, 30, 21),
                                (x+5, y-8, z, 27, 16)], 8)
        # Cheek fans, swept well away from the jaw.
        cheek = (0xffdd9e, ivory, 0xffecd1) if tiger else (fur, bridge, cream)
        for i in range(3):
            lock(cheek[i],
                 (74, 155-33*i, 84*s), (45, 135-34*i, 113*s),
                 (-75, 149-65*i, (192-14*i)*s), 42)
        # Raise the lip behind each canine to show the side teeth.
        facet(s, ink, [(167, 72, 85), (157, 79, 92), (115, 111, 107),
                       (115, 92, 103), (132, 70, 91), (165, 61, 78)])
        facet(s, 0xffe6bc, [(160, 73, 88), (150, 65, 87), (146, 80, 96)])
        # The exposed canines tuck into the lip under the whisker pads.
        mass(ivory, [(195, 43, 59*s, 2, 2), (191, 77, 56*s, 13, 12),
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

        glare(s, tiger, eye)
        if tiger:
            facet(s, ink, [(112, 166, 101), (97, 142, 123), (68, 129, 141), (89, 159, 127)])
            facet(s, ink, [(72, 173, 132), (27, 156, 161), (-53, 181, 160), (21, 178, 153)])
            facet(s, ink, [(52, 127, 146), (9, 111, 165), (-43, 129, 172), (25, 126, 158)])
        else:
            facet(s, 0x522126, [(141, 175, 54), (136, 155, 64), (131, 133, 103), (130, 171, 82)])
        oval(ivory if tiger else cream, 162, 109, 45*s, 57, 40, 55, 10)
        for x, y, z in [(206, 118, 79), (186, 110, 97), (196, 99, 86)]:
            oval(rust if not tiger else ink, x, y, z*s, 4, 4, 4, 5)

    if tiger:
        for i in range(-1, 2):
            lock(0xea5515 if i else 0xf97d17, (16, 269, i*47), (-36, 307, i*52),
                 (-134, 366-abs(i)*23, i*82), 36)
            lock(ink, (7, 319, i*42), (-29, 334, i*51),
                 (-134, 366-abs(i)*23, i*82), 15)
        lock(ink, (-86, 315, 0), (-123, 262, 0), (-142, 158, 0), 18)
        lock(ink, (44, 305, 0), (102, 261, 0), (141, 207, 0), 18)
        for s in (-1, 1):
            facet(s, ink, [(61, 317, 32), (35, 314, 73), (85, 290, 41), (112, 263, 28)], 34)
            facet(s, ivory, [(72, 241, 125), (110, 242, 86), (134, 216, 70)])
    else:
        lock(0x97311b, (20, 312, 0), (81, 304, 0), (138, 235, -28), 40)
        lock(0xf0671d, (-94, 382, 0), (74, 341, 4), (139, 242, -28), 32)
        lock(0xffb132, (-68, 387, 0), (90, 347, 9), (139, 250, -27), 13)
        lock(0xa8361d, (96, 41, 0), (127, 12, 0), (88, -41, 0), 38)

output = Path(__file__).resolve().parents[1] / "lib" / "stoop-cats.json"
output.write_text(json.dumps(cats, separators=(",", ":")) + "\n")
print(output.name, output.stat().st_size, "bytes", [sum(len(f)//3 for _, _, f in cat) for cat in cats])
