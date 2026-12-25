"""Rebuild the rigid clothing panels with Blender 4.3.

blender --background --factory-startup --python scripts/stoop-tailoring.py

Cross sections use millimetres, X forward, Y up, Z across the athlete. Convert
to Blender axes before smoothing, then back to game axes for the compact mesh.
"""
import json
from math import cos, sin, tau
from pathlib import Path

import bpy

TOP, CUFF, STRIPE, INK, WHITE, MITT, FOLD, LEG = range(8)
panels = {}


def sew(name, rows, sectors=12, warp=None, smooth=False, exponent=1):
    """Loft a closed garment shell through shaped elliptical sections."""
    verts, faces, slots = [], [], []
    for i, (height, depth, width, shift, slot) in enumerate(rows):
        for j in range(sectors):
            a = j * tau / sectors
            u, v = cos(a), sin(a)
            x = shift + depth * (abs(u) ** exponent) * (1 if u > 0 else -1)
            z = width * (abs(v) ** exponent) * (1 if v > 0 else -1)
            pos = (x, height, z)
            if warp:
                pos = warp(i, u, v, *pos)
            verts.append((pos[0], -pos[2], pos[1]))
            if i:
                k = (i - 1) * sectors
                a0, a1 = k + j, k + (j + 1) % sectors
                faces.append((a0, a0 + sectors, a1 + sectors, a1))
                slots.append(slot)
    faces.extend([tuple(range(sectors)), tuple(range(len(verts)-1, len(verts)-sectors-1, -1))])
    slots.extend((rows[0][4], rows[-1][4]))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for i in range(8):
        mesh.materials.append(bpy.data.materials.get(str(i)) or bpy.data.materials.new(str(i)))
    for polygon, slot in zip(mesh.polygons, slots):
        polygon.material_index = slot
    if smooth:
        obj.modifiers.new("Round the piping", "SUBSURF").levels = 1
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    baked = evaluated.to_mesh()
    baked.calc_loop_triangles()
    xyz = [round(axis) for p in baked.vertices for axis in (p.co.x, p.co.z, -p.co.y)]
    tris = [n for t in baked.loop_triangles for n in (t.material_index, *t.vertices)]
    assert len(xyz) < 1800
    panels[name] = [xyz, tris]
    evaluated.to_mesh_clear()


# The varsity collar dips under the throat. Keep the contrasting double welt
# parallel to the neckline and ease the top edge into the neck.
sew("collar", [
    (526,105,129,0,TOP), (547,113,133,0,TOP), (553,112,131,0,STRIPE),
    (562,108,126,0,TOP), (569,106,121,0,WHITE), (579,100,111,0,TOP),
    (578,81,88,0,TOP), (555,64,68,0,INK)],
    sectors=16, warp=lambda i,u,v,x,y,z: (x, y-15*u, z))

# The yoke hangs a little lower over the shoulder blades. Piping rolls down
# to meet the sleeve bands. The overshirt's back has an inverted kick pleat.
sew("yoke", [
    (382,127,174,-4,TOP), (398,154,214,-14,FOLD), (405,153,216,-14,STRIPE),
    (454,159,220,-8,TOP), (485,150,222,-7,TOP), (514,127,207,-8,TOP),
    (535,108,164,-7,TOP), (555,87,114,-9,TOP)], sectors=20,
    warp=lambda i,u,v,x,y,z: (x-6*max(0,-u)**20, y+29*u, z))

sew("hood", [
    (338,32,52,-145,INK), (377,52,99,-149,INK), (440,83,144,-138,TOP),
    (488,100,157,-109,TOP), (502,98,161,-93,INK), (550,108,144,-77,TOP),
    (586,97,128,-55,TOP), (592,86,116,-44,STRIPE), (573,71,109,-35,INK)],
    warp=lambda i,u,v,x,y,z: (x, y+u*(60 if i<5 else -19), z), smooth=True, sectors=10)

# Bias the folds away from the elbow and the ankle. These shells overlap the
# smooth underlayer only at the top and bottom to prevent gaps during a kick.
sew("sleeve", [
    (-868,63,60,0,CUFF), (-806,70,68,0,CUFF), (-746,89,82,0,CUFF),
    (-697,77,76,2,CUFF), (-669,78,77,4,CUFF), (-578,94,87,4,CUFF),
    (-401,89,86,5,CUFF), (-363,78,75,4,CUFF)], sectors=12,
    warp=lambda i,u,v,x,y,z: (x, y + u*(16,30,67,50,46,15,-46,0)[i]+v*14, z))

sew("ankle", [
    (-822,67,64,0,LEG), (-764,79,75,-4,LEG), (-706,79,77,-4,LEG),
    (-657,70,68,-3,LEG), (-596,80,78,-4,LEG), (-513,83,76,-9,LEG),
    (-427,66,62,-10,LEG)], sectors=12,
    warp=lambda i,u,v,x,y,z: (x, y + v*(0,-14,-33,35,39,-12,0)[i]+u*22, z))

# Soft boxing glove with a squared striking face and a rolled palm seam.
sew("glove", [
    (-70,44,37,41,INK), (-55,62,61,38,MITT), (-20,84,77,38,MITT),
    (-11,89,79,39,INK), (-4,90,79,39,INK), (14,95,85,40,MITT),
    (60,93,82,40,MITT), (88,79,75,41,MITT), (94,42,55,49,MITT)],
    sectors=10, exponent=.63, smooth=True,
    warp=lambda i,u,v,x,y,z: (x, y+u*9,z))

# Leather toe, stacked rubber sole and padded ankle. The asymmetric heel
# rolls up above the sole while the shoe's tongue slopes toward the toe.
sew("runner", [
    (-85,127,60,61,INK), (-77,142,72,61,INK), (-58,144,74,61,WHITE),
    (-49,144,74,61,TOP), (-39,144,74,61,STRIPE), (-17,141,71,61,WHITE),
    (0,118,67,43,WHITE), (29,85,65,11,WHITE), (52,73,64,0,TOP),
    (67,77,68,-4,TOP), (77,74,64,-6,WHITE), (77,57,53,-6,WHITE),
    (36,52,49,-5,INK)], sectors=16, exponent=.78,
    warp=lambda i,u,v,x,y,z: (x, y+max(0,u)**5*(6,7,9,14,16,12,7,9,0,0,0,0,0)[i], z))

target = Path(__file__).resolve().parents[1] / "lib" / "stoop-tailoring.json"
target.write_text(json.dumps(panels, separators=(",", ":"))+"\n", encoding="utf-8")
print({name: len(tris)//4 for name, (_, tris) in panels.items()})
