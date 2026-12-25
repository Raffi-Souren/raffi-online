"""A quick photo studio for judging shapes: Cycles on the CPU, denoised."""
import math, time
import bpy
import numpy as np
from mathutils import Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"
    s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 3; s.cycles.transparent_max_bounces = 6
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
    s.render.film_transparent = False
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.045, .035, .07, 1)
    return s


def lamp(name, at, look, size, power, color):
    d = bpy.data.lights.new(name, "AREA"); d.size = size; d.energy = power; d.color = color
    o = bpy.data.objects.new(name, d); o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o); return o


def lights(rim=(1, .45, .25), rim2=(.3, .55, 1)):
    lamp("key", (-1.7, -2.6, 2.9), (0, 0, 1.2), 1.1, 190, (1, .93, .84))
    lamp("fill", (2.4, -2.2, 1.2), (0, 0, 1), 2.4, 38, (.7, .78, 1))
    lamp("rim", (2.1, 1.9, 2.3), (0, 0, 1.2), .7, 230, rim)
    lamp("rim2", (-2.2, 1.7, 1.6), (0, 0, 1.1), .7, 150, rim2)


def floor():
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0)); o = bpy.context.object
    m = bpy.data.materials.new("floor"); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (.05, .042, .075, 1); p.inputs["Roughness"].default_value = .55
    o.data.materials.append(m); return o


def shoot(path, eye, look, lens=60, w=480, h=720, samples=24):
    s = bpy.context.scene
    cam = s.camera
    if not cam:
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.collection.objects.link(cam); s.camera = cam
    cam.data.lens = lens; cam.location = eye
    cam.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    s.render.resolution_x, s.render.resolution_y = w, h; s.cycles.samples = samples
    s.render.filepath = path; s.render.image_settings.file_format = "PNG"
    t = time.time(); bpy.ops.render.render(write_still=True); print("shot", path, round(time.time() - t, 1), "s")


def mesh(name, verts, faces, material=None, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in np.asarray(verts)], [], [tuple(f) for f in faces]); m.update()
    if smooth: m.polygons.foreach_set("use_smooth", np.ones(len(m.polygons), bool))
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    if material: m.materials.append(material)
    return o


def plain(name, color, rough=.5, metal=0, sss=0, coat=0, sheen=0, emit=None, power=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    if isinstance(color, int): color = [(c / 255 / 12.92 if c / 255 <= .04045 else ((c / 255 + .055) / 1.055) ** 2.4) for c in (color >> 16, color >> 8 & 255, color & 255)]
    p.inputs["Base Color"].default_value = (*color, 1); p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal
    if sss: p.inputs["Subsurface Weight"].default_value = sss; p.inputs["Subsurface Radius"].default_value = (.012, .004, .002); p.inputs["Subsurface Scale"].default_value = 1
    if coat: p.inputs["Coat Weight"].default_value = coat
    if sheen: p.inputs["Sheen Weight"].default_value = sheen
    if emit: p.inputs["Emission Color"].default_value = (*emit, 1); p.inputs["Emission Strength"].default_value = power
    return m
