"""Bake small, original silhouette details with Blender 4.
blender --background --factory-startup --python scripts/stoop-portraits.py
The modelling axes match the rig in stoop-model.ts, millimetres with +Y up.
"""

import json
import math
from pathlib import Path

import bpy
import bmesh

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = [[] for _ in range(5)]
root = Path(__file__).resolve().parents[1]
palette = [0x291f2b, 0x372433, 0x4a303a, 0x654344, 0x231927,
           0x291b31, 0x492d47, 0xd79a51, 0x171226, 0x382437, 0x52334a]
materials = []
for color in palette:
    mat = bpy.data.materials.new(f"{color:06x}")
    mat.diffuse_color = tuple(((color >> shift & 255)/255)**2.2 for shift in (16,8,0)) + (1,)
    materials.append(mat)


def strand(owner, name, tint, radius, controls, closed=False, steps=3):
    """Shape an editable tapered Bezier lock before baking its bevel."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = steps
    curve.bevel_depth = radius
    curve.bevel_resolution = 0
    curve.use_fill_caps = True
    curve.twist_mode = "MINIMUM"
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(controls) - 1)
    spline.use_cyclic_u = closed
    for bp, point in zip(spline.bezier_points, controls):
        bp.co = point[:3]
        bp.handle_left_type = bp.handle_right_type = "AUTO"
        bp.radius = point[3] if len(point) > 3 else 1
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(materials[tint])
    parts[owner].append((tint, obj))


# The upper sweep starts behind Sonny's part. The temple curls sit above
# the round frames, with separate copper pins and slim acetate arms.
for side in (-1, 1):
    ring = [(116-11*math.cos(i*math.pi/4),144+34*math.sin(i*math.pi/4),
             side*(46+36*math.cos(i*math.pi/4))) for i in range(8)]
    strand(0,"Round frame",8,4.8,ring,True)
    strand(0,"Temple",8,4,[(105,150,side*82),(77,151,side*100),
                           (6,151,side*111),(-18,135,side*107,.55)])
    strand(0,"Rivet",7,3.4,[(108,151,side*82),(104,151,side*87)])
    for k in range(3):
        strand(0,"Temple wave",k,14,[(60,240+k*7,side*76,.6),
               (41-k*25,227,side*(94+7*k)),(20-k*27,195,side*107,.95),
               (31-k*30,164+k*8,side*101,.1)])
strand(0,"Bridge",8,4.8,[(127,149,-12),(129,153,0),(127,149,12)])
for i in range(-3,4):
    z = i*27
    h = 304-abs(i)*5
    strand(0,"Swept fringe",[1,0,2,1,0,2,1][i+3],24,[
        (-86,h-48,z*.62,.55),(-22,h,z*.9,1.14),(55,h-3,z,1.26),
        (101-abs(i)*6,h-34,z+23,1.12),(114-abs(i)*8,218+i*5,z+17,.79),
        (103-abs(i)*10,199+i*5,z-2,.08)])
strand(0,"Loose curl",2,14,[(85,263,15),(117,242,-9),(119,206,1,.84),(108,188,19,.06)])
for i in range(3):
    strand(0,"Crown highlight",3,4,[(4,322-6*i,-16+i*28,.16),
           (43,328-6*i,i*28),(84,312-6*i,15+i*28,.16)])

# Distinct profiles even when the fighters change sides.
for side in (-1, 1):
    strand(1,"Ribbon",7,6,[(-110,270,side*25),(-168,284,side*47),(-225,263,side*42,.17)])
    strand(1,"Ponytail",5,18,[(-140,280,side*28),(-224,268,side*42),
           (-279,194,side*38),(-305,88,side*22,.7),(-347,65,side*21,.04)])
    strand(1,"Side bang",6,10,[(39,272,side*93),(77,220,side*92),
           (53,158,side*96,.85),(61,113,side*90,.03)])
    for i in range(3):
        strand(2,"Quiff",4+i%2,20,[(7,275,i*side*30),(51,302,i*side*30,1.14),
               (104,297,i*side*30,.64),(117,321,i*side*28,.04)])
        strand(3,"Braided loop",9+i%2,11,[(-96+i*40,248,side*115),
               (-123+i*37,276,side*151),(-77+i*44,309,side*159),
               (-30+i*39,287,side*150),(-48+i*32,255,side*170)])
        strand(4,"Fade ridge",4+i%2,9,[(-103,250,side*(i*30+10)),
               (-38,299,side*(i*30+10)),(56,299,side*(i*30+10)),(89,261,side*(i*30+10))])

# Weld adjacent rings, triangulate once, and send only indexed millimetre
# coordinates to the game. All details join the single head draw.
bpy.context.view_layer.update()
graph = bpy.context.evaluated_depsgraph_get()
faces = []
for group in parts:
    result = []
    for tint, ob in group:
        bm = bmesh.new()
        evaluated = ob.evaluated_get(graph)
        bm.from_mesh(evaluated.to_mesh())
        evaluated.to_mesh_clear()
        bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.2)
        bmesh.ops.triangulate(bm,faces=bm.faces[:])
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        bm.verts.index_update()
        result.append([palette[tint],
                       [int(round(v)) for vert in bm.verts for v in vert.co],
                       [v.index for f in bm.faces for v in f.verts]])
        bm.free()
    faces.append(result)
out = root / "lib" / "stoop-portraits.json"
out.write_text("[\n"+",\n".join(json.dumps(g,separators=(",",":")) for g in faces)+"\n]\n")
print("Baked triangles", [sum(len(m[2])//3 for m in group) for group in faces])
