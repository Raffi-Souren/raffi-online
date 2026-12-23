"""Original CC0 road paint. Rebuild with blender -b -t 2 -P public/world/tools/bake-crosswalk.py"""
from pathlib import Path
from random import Random

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 16
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 248, 124
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.quality = 82
scene.view_settings.view_transform = 'Standard'
scene.render.dither_intensity = 0
scene.world = bpy.data.worlds.new('Exposed street')
scene.world.color = (0, 0, 0)
bpy.ops.object.camera_add(location=(0, 0, 2))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 15

# Orthographic pigment coverage only. The game provides lighting, grit and rain.
paint = bpy.data.materials.new('Scuffed thermoplastic')
paint.use_nodes = True
tree = paint.node_tree
nodes = tree.nodes
coords = nodes.new('ShaderNodeTexCoord')
noise = nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 7.5
noise.inputs['Detail'].default_value = 3
tree.links.new(coords.outputs['Object'], noise.inputs['Vector'])
ramp = nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position = .31
ramp.color_ramp.elements[1].position = .62
ramp.color_ramp.elements[1].color = (.96, .96, .96, 1)
ramp.color_ramp.elements.new(.45).color = (.67, .67, .67, 1)
wear = nodes.new('ShaderNodeMath')
wear.operation = 'SUBTRACT'
tracks = nodes.new('ShaderNodeVertexColor')
tracks.layer_name = 'Wheel paths'
tree.links.new(noise.outputs['Fac'], wear.inputs[0])
tree.links.new(tracks.outputs['Color'], wear.inputs[1])
tree.links.new(wear.outputs[0], ramp.inputs[0])
emission = nodes.new('ShaderNodeEmission')
tree.links.new(ramp.outputs['Color'], emission.inputs['Color'])
tree.links.new(emission.outputs[0], nodes['Material Output'].inputs['Surface'])

# Twelve bars at avenue scale. Smaller roads take fewer whole bars. Each
# long edge has its own chips where wheels shear the paint off the aggregate.
rng = Random(1949)
verts, faces = [], []
for i in range(12):
    x = (i - 5.5) * 1.25
    for row in range(101):
        y = -1.41 + row * .0282
        n = len(verts)
        for side in [-1, 1]:
            edge = .319 - rng.random() ** 10 * .15
            corner = rng.uniform(-.05, .05) if row in (0, 100) else 0
            verts.append((x + side * edge, (y + corner) * 7.5 / 3.2, 0))
        if row:
            faces.append((n - 2, n - 1, n + 1, n))
mesh = bpy.data.meshes.new('Crossing')
mesh.from_pydata(verts, [], faces)
# Two worn tracks per five-metre lane, visible from either direction.
tracks = mesh.color_attributes.new(name='Wheel paths', type='FLOAT_COLOR', domain='POINT')
for j, v in enumerate(mesh.vertices):
    distance = abs(abs(v.co.x % 5 - 2.5) - .81)
    loss = max(0, .145 - distance * .29) * rng.uniform(.8, 1.25)
    tracks.data[j].color = (loss, loss, loss, 1)
mesh.materials.append(paint)
scene.collection.objects.link(bpy.data.objects.new(mesh.name, mesh))
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'assets/materials/urban/crosswalk.webp')
bpy.ops.render.render(write_still=True)
