"""Pictures of a finished fighter, lit the way the game lights it."""
import sys, os
import bpy
import numpy as np
import studio
from PIL import Image


def load(folder, offset=(0, 0, 0), turn=0, transform=None, name="f"):
    d = np.load(f"{folder}/mesh.npz"); v = d["v"].copy(); n = d["n"].copy()
    if transform is not None: v, n = transform(v, n, d["w"])
    a = np.radians(turn); R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]); v = v @ R.T + offset; n = n @ R.T
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(x) for x in v], [], [tuple(int(i) for i in x) for x in d["f"]]); m.uv_layers.new(name="atlas").data.foreach_set("uv", d["uv"][d["f"].ravel()].astype(np.float32).ravel()); m.polygons.foreach_set("use_smooth", np.ones(len(m.polygons), bool)); m.normals_split_custom_set([tuple(x) for x in n[d["f"].ravel()]]); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    mat = bpy.data.materials.new(name); mat.use_nodes = True; t = mat.node_tree; p = t.nodes["Principled BSDF"]; L = t.links
    def tex(x, data):
        q = t.nodes.new("ShaderNodeTexImage"); q.image = bpy.data.images.load(f"{folder}/{x}.png", check_existing=False); q.image.colorspace_settings.name = "Non-Color" if data else "sRGB"; return q
    c, orm, nm, g = tex("color", 0), tex("orm", 1), tex("normal", 1), tex("glow", 0); s = t.nodes.new("ShaderNodeSeparateColor"); L.new(orm.outputs[0], s.inputs[0]); L.new(c.outputs[0], p.inputs["Base Color"]); L.new(s.outputs[1], p.inputs["Roughness"]); L.new(s.outputs[2], p.inputs["Metallic"]); q = t.nodes.new("ShaderNodeNormalMap"); L.new(nm.outputs[0], q.inputs["Color"]); L.new(q.outputs[0], p.inputs["Normal"]); L.new(g.outputs[0], p.inputs["Emission Color"]); p.inputs["Emission Strength"].default_value = 3
    m.materials.append(mat); return o


VIEWS = dict(front=((-1.55, -4.2, 1.25), (0, 0, .95), 64, 520, 760), back=((1.7, 4.2, 1.3), (0, 0, .95), 64, 520, 760), side=((-4.4, -.6, 1.15), (0, 0, .95), 64, 520, 760), bust=((-.5, -1.35, 1.72), (0, -.03, 1.6), 62, 620, 620), face=((-.3, -.95, 1.72), (0, -.04, 1.69), 80, 560, 560), low=((-1.2, -2.2, .5), (0, 0, .42), 60, 520, 520))

if __name__ == "__main__":
    folder, out, *names = sys.argv[1:]; studio.reset(); studio.lights(); studio.floor(); load(folder); top = np.load(f"{folder}/mesh.npz")["v"][:, 2].max()
    for n in names or ["front", "back", "bust"]: e, l, lens, w, h = VIEWS[n]; studio.shoot(f"{out}-{n}.png", e, l, lens, w, h, 20)
