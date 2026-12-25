"""Blender 4.3 • blender -b --factory-startup --python scripts/stoop-guests.py

Vega and Circuit sit on the same neck pivot as the street fighters.
All coordinates are local millimetres. The camera looks down -Z.
"""
import json
from math import cos, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
vega, circuit = [], []
skin, shadow, wine, ruby, fire = 0xe08b64, 0x9e4845, 0x640e34, 0xb1123c, 0xff4149
gold, pearl, ink = 0xffce49, 0xfff3d9, 0x201429
midnight, graphite, edge, mint = 0x182036, 0x384566, 0x8294c9, 0x36ffcf


def join(color, rings, closed=False):
    """Bridge circular patches or contours and bake a closed oriented BMesh."""
    mesh = bmesh.new()
    rows = [[mesh.verts.new(tuple(round(v) for v in p)) for p in row] for row in rings]
    for a, b in zip(rows, rows[1:] + rows[:int(closed)]):
        for i in range(len(a)):
            mesh.faces.new([a[i-1], a[i], b[i], b[i-1]])
    if not closed:
        for cap in (rows[0], rows[-1]):
            mesh.faces.new(cap)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=.1)
    bmesh.ops.triangulate(mesh, faces=list(mesh.faces))
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    mesh.verts.index_update()
    assert all(f.calc_area() > 0 for f in mesh.faces)
    assert all(e.is_manifold for e in mesh.edges)
    parts.append([color, [int(u) for p in mesh.verts for u in p.co],
                  [p.index for f in mesh.faces for p in f.verts]])
    mesh.free()


def slices(color, rings, n=12):
    join(color, [[(x+d*cos(j*tau/n), y, z+w*sin(j*tau/n)) for j in range(n)]
                 for x,y,z,d,w in rings])


def oval(color, x, y, z, d, h, w, n=8):
    slices(color, [(x, y+h*a, z, d*r, w*r)
                   for a,r in [(-.9,.43),(-.35,.94),(.35,.94),(.9,.43)]], n)


def sweep(color, path, depth=1, axis=(0,0,1), n=7):
    """Transport an oval section along a tapered guide."""
    line = [Vector(p[:3]) for p in path]
    rows = []
    for i, (point, (_,_,_,r)) in enumerate(zip(line,path)):
        tangent = (line[min(i+1,len(line)-1)] - line[max(i-1,0)]).normalized()
        x = tangent.cross(Vector(axis)).normalized()
        z = x.cross(tangent)
        rows.append([point + r*(cos(j*tau/n)*x + depth*sin(j*tau/n)*z) for j in range(n)])
    join(color, rows)


def hoop(color, x, y, z, rx, ry, radius):
    join(color, [[(x+cos(a)*(rx+radius*cos(b)), y+sin(a)*(ry+radius*cos(b)), z+radius*sin(b))
                  for b in (i*tau/6 for i in range(6))] for a in (j*tau/16 for j in range(16))], True)


parts = vega
# Rounded forehead, high cheeks and a slim jaw.
slices(skin, [(72,10,0,24,29),(49,24,0,54,48),(24,52,0,80,67),
              (6,101,0,102,97),(0,126,0,109,100),(0,145,0,107,98),
              (0,183,0,109,102),(-5,225,0,104,100),(-18,264,0,84,82),
              (-22,277,0,57,60)],16)
slices(skin, [(110,96,0,8,10),(114,103,0,17,16),(113,115,0,14,14),
              (104,161,0,7,8)],8)
sweep(0xd22b46, [(102,71,-24,2),(107,67,-9,6),(109,66,7,6),(103,71,24,2)], axis=(0,1,0))
sweep(wine, [(103,74,-27,2),(110,75,-9,5),(111,73,0,4),(110,75,10,5),(103,74,27,2)], axis=(0,1,0))
for s in [-1,1]:
    oval(skin, -6,127,99*s,24,32,14)
    oval(shadow, -3,126,111*s,13,18,5)
    # Winged liner and jade irises. Keep the eyelid visible below the fringe.
    sweep(pearl, [(105,138,s*17,3),(100,142,s*37,12),(91,146,s*54,10),(81,151,s*66,2)], axis=(0,1,0))
    oval(ink, 103,142,41*s,7,13,11)
    oval(0x16786c, 109,141,41*s,4,9,7)
    oval(ink, 112,143,40*s,3,7,4,6)
    oval(pearl, 115,146,38*s,2,3,3,4)
    sweep(ink, [(107,142,s*14,2),(104,152,s*35,4),(97,156,s*52,5),
                (84,155,s*66,5),(75,163,s*80,2)], axis=(0,1,0))
    sweep(wine, [(108,165,15*s,4),(101,174,41*s,7),(86,180,64*s,6),(72,171,76*s,2)], axis=(0,1,0))
    oval(gold, 1,103,s*116,11,11,10)
    hoop(gold, 4,66,122*s,27,35,6)

# Long, asymmetric wave anchored behind the ears and tapering over one shoulder.
oval(wine,-35,222,0,108,88,118,12)
oval(wine,31,218,-64,68,78,49,10)
for s in [-1,1]:
    sweep(wine, [(-55,251,s*48,60),(-100,187,s*61,62),(-117,84,s*57,50),
                 (-170,14,s*44,42),(-210,-63,s*27,27),(-265,-105,s*21,3)])
for i in range(4):
    sweep([wine, ruby, 0xdf2040, ruby][i], [
        (52-i*24,252,22-29*i,42), (-18-i*25,266,34-33*i,54),
        (-83-i*18,235,46-37*i,46), (-103-i*18,171,60-40*i,46),
        (-113-i*16,103,78-36*i,43), (-150-i*16,49+i*10,91-35*i,42),
        (-200-i*13,1+i*14,102-33*i,42), (-217-i*19,-47+i*12,113-32*i,34),
        (-217-i*21,-99+i*17,118-31*i,22), (-253-i*28,-145+i*21,102-27*i,4)], depth=1.13)
sweep(ruby, [(-81,259,65,5),(-108,205,96,22),(-110,112,111,25),(-156,48,123,21),
             (-196,7,136,22),(-222,-61,139,15),(-234,-126,114,3)])
sweep(fire, [(-99,229,99,4),(-117,158,126,8),(-137,90,131,9),(-182,23,149,7),(-219,-13,147,2)])
sweep(ruby, [(43,231,-77,28),(19,184,-102,23),(-24,154,-103,18),(-47,117,-101,4)])
# A swept fringe with separate roots, arcing above the eyebrow.
sweep(ruby, [(49,240,67,41),(85,255,18,55),(88,238,-49,49),(70,196,-91,32),
             (62,151,-102,19),(46,111,-113,4)], axis=(1,0,0))
sweep(fire, [(115,269,24,4),(126,247,-24,13),(124,214,-68,9),(94,170,-91,2)], axis=(1,0,0))
sweep(0xe62649, [(47,253,17,39),(49,252,72,41),(30,210,94,33),(20,162,103,14),(25,130,112,3)])
sweep(gold, [(55,205,112,5),(28,194,126,5),(3,185,113,5)], n=6)

parts = circuit
# A full-face helmet with a projecting chin guard, suspended eye shield and a
# central cooling fin. The light strip is geometry, readable without bloom.
slices(midnight, [(28,4,0,70,75),(18,29,0,106,104),(-1,71,0,128,117),
                  (-6,162,0,141,131),(-14,221,0,132,135),(-24,277,0,112,114),
                  (-29,305,0,78,78),(-37,315,0,38,43)],16)
slices(graphite, [(-14,199,0,151,142),(-19,241,0,150,139),
                  (-21,268,0,135,124),(-28,302,0,104,99),(-30,316,0,58,68)],16)
sweep(edge, [(93,248,0,11),(42,299,0,13),(-48,319,0,13),(-139,290,0,9),(-200,275,0,3)],depth=1.9)
sweep(mint, [(106,252,0,4),(47,303,0,5),(-51,326,0,5),(-136,296,0,3)])


def visor(color, inset, profile):
    # Wrap each chevron around the front while keeping the pointed midline.
    guide = [(-16,139,35),(65,130,34),(113,93,21),(153,40,9),(161,0,0)]
    arc = [(x,-z,h) for x,z,h in guide[:-1]] + guide[::-1]
    join(color, [[(x+u,y+h*rise,z*(1+u/185)) for u,y,rise in [
        (inset-13,*profile[0]), (inset,*profile[0]), (inset,*profile[1]), (inset-13,*profile[1])]]
        for x,z,h in arc])


visor(0x060e20, 0, [(85,1.25),(201,.58)])
visor(0x11606e, 3, [(119,1.34),(177,.99)])
visor(mint, 7, [(132,1.38),(166,1.07)])
visor(0xcaffee, 9, [(148,1.27),(156,1.19)])
visor(edge, 6, [(193,.68),(203,.68)])
slices(graphite, [(93,15,0,32,58),(94,31,0,50,74),(87,60,0,71,84),
                  (84,84,0,71,92),(85,101,0,54,78)],10)
for s in [-1,1]:
    # Swept alloy cheek plates, three jaw vents and a concentric headset.
    def plate(color, thickness, outline):
        join(color, [[(x,y,s*(z+delta)) for x,y,z in outline] for delta in [-thickness,0]])
    plate(graphite,28, [(-111,98,97),(-51,41,110),(71,31,89),(151,78,44),
                        (100,95,96),(14,153,137),(-55,173,132)])
    plate(edge,12, [(-12,117,142),(74,82,114),(134,84,81),(59,104,125)])
    for i in range(3):
        x=42+i*21
        z=116-i*9
        plate(midnight,11, [(x,51,z),(x+11,51,z-4),(x+22,72,z),(x+10,72,z+4)])
    for z,r,color in [(113,60,midnight),(135,50,edge),(139,44,graphite),(145,34,midnight)]:
        join(color, [[(-53+r*cos(j*tau/12),167+r*sin(j*tau/12),s*(z+v)) for j in range(12)]
                     for v in [0,10]])
    hoop(mint,-53,167,s*156,24,24,5)
    plate(graphite,15, [(-75,198,131),(-164,219,72),(-208,250,53),(-98,239,112)])
    plate(mint,8, [(-111,219,124),(-174,234,78),(-202,248,60),(-131,230,113)])
    sweep(mint, [(142,40,28*s,4),(153,49,23*s,5),(154,58,17*s,4)])

target = Path(__file__).resolve().parents[1] / "lib" / "stoop-guests.json"
target.write_text(json.dumps([vega,circuit], separators=(",", ":"))+"\n", encoding="utf-8")
print(target.name, target.stat().st_size, "bytes", [sum(len(f)//3 for _,_,f in p) for p in [vega,circuit]])
