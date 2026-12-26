"""Hang cloth on a still body and remember the result."""
import hashlib, os, time
import bpy
import numpy as np
from geo import Geo

CACHE = os.environ.get("FORGE_CACHE", os.path.join(os.path.dirname(__file__), "..", "cache")); os.makedirs(CACHE, exist_ok=True)


def thing(g, name="tmp"):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(x) for x in g.v], [], g.f); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); return o


def drop(o):
    m = o.data; bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(m)


def drape(g, solids, pin, frames=40, tension=18, bend=.6, mass=.35, damping=2, self_gap=.003, gap=.004, quality=5, gravity=9.81, shrink=0, pressure=0, wind=None, friction=12, sew=None):
    key = hashlib.sha1(repr((frames, tension, bend, mass, damping, self_gap, gap, quality, gravity, shrink, pressure, wind, friction)).encode())
    for a in [g.v, np.concatenate([np.array(q) for q in g.f]), pin, *[x for q in solids for x in (q.v, np.concatenate([np.array(p) for p in q.f]))]]: key.update(np.round(np.asarray(a, float), 6).tobytes())
    path = f"{CACHE}/drape-{key.hexdigest()[:20]}.npy"
    if os.path.exists(path): out = g.copy(); out.v = np.load(path); return out
    t = time.time(); scene = bpy.context.scene; scene.gravity = (0, 0, -gravity); hold = []
    for q in solids:
        o = thing(q, "solid"); o.modifiers.new("col", "COLLISION"); o.collision.thickness_outer = gap; o.collision.cloth_friction = friction; o.collision.damping = .4; hold.append(o)
    if wind:
        e = bpy.data.objects.new("wind", None); bpy.context.collection.objects.link(e); hold.append(e)
        bpy.context.view_layer.objects.active = e; e.field_settings_ensure() if hasattr(e, "field_settings_ensure") else None
        for x in bpy.context.selected_objects: x.select_set(False)
        e.select_set(True); bpy.ops.object.forcefield_toggle(); e.field.type = "WIND"; e.field.strength = wind[0]; e.rotation_euler = wind[1]
    o = thing(g, "cloth"); vg = o.vertex_groups.new(name="pin")
    for i, w in enumerate(np.asarray(pin, float)):
        if w > 1e-3: vg.add([i], float(min(w, 1)), "ADD")
    m = o.modifiers.new("cloth", "CLOTH"); c = m.settings
    c.quality = quality; c.mass = mass; c.tension_stiffness = c.compression_stiffness = tension; c.shear_stiffness = tension / 3; c.bending_stiffness = bend; c.air_damping = damping
    c.vertex_group_mass = "pin"; c.shrink_min = shrink
    if pressure: c.use_pressure = True; c.uniform_pressure_force = pressure
    k = m.collision_settings; k.distance_min = gap; k.collision_quality = 3; k.use_self_collision = self_gap > 0; k.self_distance_min = self_gap or .001
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
    for f in range(1, frames + 1): scene.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); v = np.empty(len(g.v) * 3, np.float32); e.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3).astype(float)
    scene.frame_set(1); drop(o)
    for q in hold:
        if q.type == "MESH": drop(q)
        else: bpy.data.objects.remove(q, do_unlink=True)
    np.save(path, v); out = g.copy(); out.v = v; print(f"  draped {len(v)} points in {time.time() - t:.1f}s"); return out
