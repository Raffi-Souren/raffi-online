"""Blender 4.3 · blender -b --factory-startup --python scripts/stoop-wild.py

Jet and Knox. Each mesh consists of colored, closed pieces, indexed in
millimetres around the neck attachment. +X is forward, +Y is up.
"""
import json
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
jet, knox = [], []
ink, milk = 0x101427, 0xfff3cf


def cut(color, points):
    """Bake convex control cages into one set of triangles per plate."""
    bm = bmesh.new()
    for p in points:
        bm.verts.new(tuple(round(v) for v in p))
    bmesh.ops.convex_hull(bm, input=bm.verts[:])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.verts.index_update()
    assert all(e.is_manifold for e in bm.edges) and all(f.calc_area() > 0 for f in bm.faces)
    head.append([color, [int(c) for v in bm.verts for c in v.co],
                 [v.index for f in bm.faces for v in f.verts]])
    bm.free()


def shape(color, sections, n=12):
    """Horizontal sections: center x, y, z, depth and half-width."""
    cut(color, [(x + d*math.cos(i*math.tau/n), y, z + w*math.sin(i*math.tau/n))
                for x, y, z, d, w in sections for i in range(n)])


def pad(color, x, y, z, d, h, w):
    shape(color, [(x, y+h*a, z, d*r, w*r) for a, r in
                  [(-.96, .27), (-.56, .84), (0, 1), (.56, .84), (.96, .27)]], 8)


def plume(color, root, bend, tip, breadth, depth):
    """Pointed form with a flattened, feather-like cross section."""
    side = (Vector(tip) - Vector(root)).cross(Vector((0, 1, 0))).normalized()
    cross = side.cross(Vector(tip) - Vector(root)).normalized()
    cut(color, [tip] + [Vector(at) + scale*(breadth*side*math.cos(i*math.pi/4)
                        + depth*cross*math.sin(i*math.pi/4))
                        for at, scale in ((root, .82), (bend, 1)) for i in range(8)])


# Jet. A peregrine's dark hood, pale cheeks and black cheek slash.
head = jet
navy, cobalt, steel = 0x192750, 0x224997, 0x427cdc
gold, sun, amber = 0xffb21b, 0xffd347, 0xd36b0c
shape(milk, [(26, -8, 0, 65, 74), (29, 49, 0, 99, 105),
             (25, 127, 0, 105, 124), (-6, 177, 0, 103, 119)], 16)
shape(navy, [(-46, 24, 0, 61, 81), (-42, 106, 0, 114, 127),
             (-14, 218, 0, 155, 142), (-12, 265, 0, 139, 133),
             (-16, 304, 0, 112, 106), (-16, 322, 0, 60, 57)], 16)

# Broad, swept back crown feathers with narrow blue edges.
for i in range(-2, 3):
    u = abs(i)
    plume((cobalt, navy, cobalt)[u], (75-19*u, 273-12*u, 51*i),
          (-35, 302-20*u, 57*i), (-216+11*u, 379-45*u, 64*i), 48, 37)
    plume(steel, (38, 301-17*u, 50*i), (-60, 337-20*u, 57*i),
          (-180+37*u, 356-39*u, 61*i), 14, 5)

# The bill has two separate shells. The tip hooks below the lower bill.
shape(amber, [(131, 65, 0, 22, 21), (157, 80, 0, 63, 38),
              (145, 109, 0, 78, 58)], 10)
shape(ink, [(159, 97, 0, 65, 53), (152, 111, 0, 82, 65)], 12)
shape(gold, [(149, 111, 0, 98, 68), (164, 147, 0, 81, 60),
             (143, 177, 0, 73, 49), (138, 196, 0, 44, 33)], 14)
shape(gold, [(231, 62, 0, 3, 4), (234, 94, 0, 16, 20),
             (225, 122, 0, 26, 31), (203, 155, 0, 18, 26)])
shape(sun, [(130, 165, 0, 65, 54), (140, 194, 0, 50, 44),
            (118, 208, 0, 22, 26)])
for s in (-1, 1):
    pad(ink, 166, 171, s*48, 12, 6, 6)
    # Ruff, white crescent at the temple and swept cheek stripe.
    for k in range(3):
        plume((navy, cobalt, navy)[k], (-57, 208-42*k, s*93),
              (-106, 194-39*k, s*107), (-212+21*k, 156-65*k, s*(110-13*k)), 34, 32)
    plume(0xe2dfcd, (25, 119, s*93), (-26, 91, s*110),
          (-105, 15, s*101), 29, 38)
    plume(milk, (33, 157, s*83), (-15, 145, s*135),
          (-106, 114, s*116), 24, 38)
    plume(ink, (90, 185, s*75), (64, 137, s*114),
          (43, 22, s*103), 37, 31)
    plume(0xbdb5aa, (1, 112, s*103), (17, 99, s*117),
          (-55, 56, s*123), 11, 9)
    # Eye rings frame a black eye with a warm iris rim under the sloping lid.
    pad(ink, 87, 211, s*84, 57, 59, 57)
    pad(sun, 107, 210, s*91, 43, 43, 46)
    pad(0x85411a, 116, 209, s*91, 35, 32, 36)
    pad(ink, 124, 207, s*90, 32, 27, 32)
    pad(milk, 149, 213, s*104, 6, 6, 7)
    plume(navy, (147, 217, s*39), (107, 244, s*92),
          (-18, 279, s*153), 39, 21)
    plume(steel, (132, 237, s*35), (92, 259, s*102),
          (-67, 266, s*157), 21, 8)


# Knox. Slab jaw, big square lip, folded neck and rising horn pair.
head = knox
hide, high, low = 0x657fa1, 0x829dbf, 0x394969
shape(hide, [(24, -9, 0, 83, 87), (14, 65, 0, 142, 139),
             (-8, 169, 0, 155, 159), (-25, 240, 0, 149, 154),
             (-34, 296, 0, 124, 117), (-34, 321, 0, 77, 87)], 16)
for i in range(3):
    shape((low, hide, high)[i],
          [(-93, 20+i*53, 0, 55, 85), (-119, 63+i*64, 0, 74, 119),
           (-112, 89+i*67, 0, 79, 131), (-98, 154+i*56, 0, 48, 96)])
shape(low, [(116, 4, 0, 68, 76), (139, 24, 0, 100, 115),
            (143, 63, 0, 100, 116)], 14)
shape(ink, [(166, 55, 0, 85, 111), (157, 71, 0, 90, 113)], 14)
shape(high, [(143, 72, 0, 110, 123), (155, 109, 0, 112, 134),
             (159, 148, 0, 99, 116), (140, 188, 0, 80, 89)], 16)
shape(hide, [(121, 123, 0, 82, 97), (152, 178, 0, 94, 85),
             (134, 208, 0, 80, 68), (91, 222, 0, 54, 44)])
# Small rear horn then the large, lighter, forward swept horn.
shape(0xc8b297, [(105, 193, 0, 51, 55), (113, 238, 0, 34, 35),
                 (99, 301, 0, 7, 6)])
shape(0xb89b77, [(193, 159, 0, 50, 52), (193, 198, 0, 55, 53),
                 (193, 216, 0, 54, 52)])
shape(0xe9d7b6, [(193, 207, 0, 50, 50), (196, 235, 0, 49, 46),
                 (201, 274, 0, 37, 35), (219, 328, 0, 18, 16)], 14)
shape(milk, [(211, 305, 0, 24, 21), (225, 345, 0, 17, 15),
             (237, 382, 0, 4, 4)])
for s in (-1, 1):
    # Broad jaw and proud cheek fold.
    pad(hide, 18, 107, s*111, 94, 83, 56)
    plume(high, (81, 127, s*105), (25, 155, s*146),
          (-69, 147, s*158), 16, 22)
    plume(low, (77, 116, s*105), (21, 136, s*145),
          (-61, 127, s*153), 16, 9)
    # Cupped, outward pointing ears.
    shape(hide, [(-77, 243, s*105, 32, 28), (-88, 304, s*135, 52, 45),
                 (-105, 351, s*151, 45, 43), (-126, 379, s*170, 19, 21)], 10)
    shape(low, [(-46, 279, s*131, 13, 16), (-46, 311, s*146, 22, 25),
                (-71, 345, s*166, 18, 27), (-104, 366, s*176, 11, 13)], 10)
    # Flared nostrils with a rim above the squared muzzle.
    pad(hide, 224, 127, s*80, 41, 41, 45)
    pad(low, 243, 130, s*94, 25, 28, 27)
    pad(ink, 249, 132, s*98, 21, 22, 23)
    # The eyes sit wide, so neither is hidden behind the horn at three quarters.
    pad(low, 74, 215, s*115, 46, 45, 48)
    pad(milk, 93, 210, s*123, 34, 26, 34)
    pad(0xff9821, 113, 209, s*124, 19, 20, 25)
    pad(ink, 123, 210, s*124, 12, 16, 15)
    pad(milk, 131, 216, s*132, 5, 5, 5)
    plume(low, (128, 215, s*82), (84, 231, s*132),
          (-28, 269, s*176), 27, 21)
    plume(high, (114, 241, s*70), (60, 257, s*130),
          (-52, 267, s*156), 23, 17)

out = Path(__file__).resolve().parents[1] / "lib" / "stoop-wild.json"
out.write_text(json.dumps([jet, knox], separators=(",", ":")) + "\n")
print(out.name, out.stat().st_size, "bytes", [sum(len(f)//3 for _, _, f in mesh) for mesh in (jet, knox)])
