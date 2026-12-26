# The phone of the landing, with the home of the app on its screen.
#
#   blender -b -P apps/web/art/phone.py -- screen.png phone.png
#   magick phone.png -crop 850x1329+153+159 +repage -quality 88 apps/web/public/screens/es/home.webp
#
# screen.png is a page of 390x844 taken at four times its size. The crop is for the
# default height; the two numbers that can follow are the height and the samples.
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

screen, out, *rest = sys.argv[sys.argv.index('--') + 1:]
HEIGHT = int(rest[0]) if rest else 1600
SAMPLES = int(rest[1]) if len(rest) > 1 else 64

# Centimetres.
SCREEN_W = 6.6
SCREEN_H = SCREEN_W * 844 / 390
BEZEL = 0.17
RIM = 0.13
W, H, DEPTH = SCREEN_W + 2 * (BEZEL + RIM), SCREEN_H + 2 * (BEZEL + RIM), 0.84
RADIUS = 1.2

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
phone = bpy.data.objects.new('phone', None)
scene.collection.objects.link(phone)


def outline(w, h, r, steps=24):
    points = []
    for cx, cy, start in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(steps + 1):
            a = math.radians(start + 90 * i / steps)
            points.append((cx * (w / 2 - r) + r * math.cos(a), cy * (h / 2 - r) + r * math.sin(a)))
    return list(dict.fromkeys((round(x, 6), round(y, 6)) for x, y in points))


def slab(name, points, z, depth, material, bevel=0.0, segments=8, parent=phone):
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x, y, z)) for x, y in points])
    uv = bm.loops.layers.uv.new()
    if depth:
        top = bmesh.ops.extrude_face_region(bm, geom=[face])['geom']
        bmesh.ops.translate(bm, verts=[v for v in top if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, -depth))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co.x / SCREEN_W + 0.5, loop.vert.co.y / SCREEN_H + 0.5)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    thing = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(thing)
    thing.parent = parent
    if bevel:
        mod = thing.modifiers.new('bevel', 'BEVEL')
        mod.width, mod.segments, mod.limit_method, mod.angle_limit = bevel, segments, 'ANGLE', math.radians(40)
        mod.use_clamp_overlap = False
    return thing


def smooth(thing):
    for p in thing.data.polygons:
        p.use_smooth = True
    mod = thing.modifiers.new('normals', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True


def material(name, **values):
    m = bpy.data.materials.new(name)
    shader = m.node_tree.nodes['Principled BSDF']
    for key, value in values.items():
        shader.inputs[key.replace('_', ' ')].default_value = value
    return m, shader


metal, shader = material('metal', Metallic=1.0, Roughness=0.36)
nodes, links = metal.node_tree.nodes, metal.node_tree.links


def math_node(kind, a, b=0.0):
    node = nodes.new('ShaderNodeMath')
    node.operation = kind
    for i, value in enumerate((a, b)):
        if isinstance(value, (int, float)):
            node.inputs[i].default_value = value
        else:
            links.new(value, node.inputs[i])
    return node.outputs[0]


# The lines of the antennas, across the frame near its corners.
place = nodes.new('ShaderNodeTexCoord')
axes = nodes.new('ShaderNodeSeparateXYZ')
links.new(place.outputs['Object'], axes.inputs[0])


def line(axis, at):
    away = math_node('ABSOLUTE', math_node('SUBTRACT', math_node('ABSOLUTE', axes.outputs[axis]), at))
    return math_node('LESS_THAN', away, 0.055)


lines = math_node('MAXIMUM', line('Y', H / 2 - 1.75), line('X', W / 2 - 1.5))
tint = nodes.new('ShaderNodeMix')
tint.data_type = 'RGBA'
links.new(lines, tint.inputs['Factor'])
colours = [i for i in tint.inputs if i.type == 'RGBA']
colours[0].default_value = (0.4, 0.39, 0.38, 1)
colours[1].default_value = (0.14, 0.137, 0.135, 1)
links.new([o for o in tint.outputs if o.type == 'RGBA'][0], shader.inputs['Base Color'])

glass, _ = material('glass', Base_Color=(0.002, 0.002, 0.0025, 1), Roughness=0.08)
dark, _ = material('dark', Base_Color=(0.004, 0.004, 0.005, 1), Roughness=0.6)
lens, _ = material('lens', Base_Color=(0.012, 0.02, 0.05, 1), Roughness=0.03)
ring, _ = material('ring', Base_Color=(0.03, 0.03, 0.034, 1), Roughness=0.4)

shown, shader = material('shown', Base_Color=(0, 0, 0, 1), Roughness=0.12, Emission_Strength=1.0)
shader.inputs['Specular IOR Level'].default_value = 0.25
image = shown.node_tree.nodes.new('ShaderNodeTexImage')
image.image = bpy.data.images.load(screen)
image.interpolation = 'Cubic'
shown.node_tree.links.new(image.outputs[0], shader.inputs['Emission Color'])

body = slab('body', outline(W, H, RADIUS), DEPTH / 2, DEPTH, metal, bevel=0.17)


def disc(x, y, r, n=32):
    turn = 2 * math.pi / n
    return [(x + r * math.cos(turn * i), y + r * math.sin(turn * i)) for i in range(n)]


def hole(name, points, deep):
    # Drawn on the plane of the bottom edge: x along it, y through the phone.
    cutter = slab(name, points, 0, deep, dark)
    cutter.matrix_local = Matrix.Translation((0, -H / 2 - 0.02, 0)) @ Matrix.Rotation(math.radians(90), 4, 'X')
    cutter.hide_render = True
    mod = body.modifiers.new(name, 'BOOLEAN')
    mod.object, mod.operation, mod.solver, mod.material_mode = cutter, 'DIFFERENCE', 'EXACT', 'TRANSFER'


body.data.materials.append(dark)
hole('port', outline(0.92, 0.3, 0.148), 0.6)
for side in (-1, 1):
    for i in range(5):
        hole(f'speaker{side}{i}', disc(side * (1.05 + 0.24 * i), 0, 0.07), 0.3)
smooth(body)

front = DEPTH / 2
slab('glass', outline(W - 2 * RIM, H - 2 * RIM, RADIUS - RIM), front + 0.03, 0.06, glass, bevel=0.028, segments=4)
slab('screen', outline(SCREEN_W, SCREEN_H, RADIUS - RIM - BEZEL), front + 0.0315, 0, shown)
top = SCREEN_H / 2 - 0.42
slab('camera', disc(0, top, 0.185, 64), front + 0.033, 0, ring)
slab('hole', disc(0, top, 0.165, 64), front + 0.034, 0, glass)
slab('lens', disc(0, top, 0.08, 48), front + 0.035, 0, lens)

for y, length in ((3.9, 1.05), (1.7, 2.0)):
    button = slab('button', outline(0.34, length, 0.165), 0.1, 0.2, metal, bevel=0.05, segments=4)
    button.matrix_local = Matrix.Translation((-W / 2, y, 0)) @ Matrix.Rotation(math.radians(-90), 4, 'Y')
    smooth(button)

# Seen from its left and from below, a little turned, so its top stays level.
right = Vector((0.81, 0, -0.587)).normalized()
up = Vector((-0.232, 0.921, -0.319))
up = (up - right * up.dot(right)).normalized()
out_of_it = right.cross(up)
phone.matrix_world = Matrix((right, up, out_of_it)).transposed().to_4x4()


def softbox(towards, distance, size, power, colour=(1, 1, 1)):
    light = bpy.data.lights.new('softbox', 'AREA')
    light.shape, light.size, light.size_y, light.energy, light.color = 'RECTANGLE', *size, power, colour
    lamp = bpy.data.objects.new('softbox', light)
    lamp.location = Vector(towards).normalized() * distance
    lamp.rotation_euler = (-lamp.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(lamp)


softbox((-0.95, 0.3, -0.25), 30, (10, 16), 2100)
softbox((-0.75, -0.75, -0.3), 34, (10, 10), 700)
softbox((0.35, -0.75, -0.75), 30, (14, 8), 1300)
softbox((-0.25, 0.95, 0.5), 34, (26, 8), 2600)
softbox((0.9, 0.05, -0.4), 34, (6, 26), 1600)

world = bpy.data.worlds.new('world')
scene.world = world
world.node_tree.nodes['Background'].inputs[0].default_value = (0.095, 0.095, 0.098, 1)

camera = bpy.data.cameras.new('camera')
eye = bpy.data.objects.new('camera', camera)
eye.location = (0, 0, 62)
scene.collection.objects.link(eye)
scene.camera = eye
camera.sensor_fit = 'VERTICAL'
camera.angle = 2 * math.atan(8.6 / 62)

render = scene.render
render.engine = 'CYCLES'
render.resolution_y, render.resolution_x = HEIGHT, round(HEIGHT * 0.72)
render.film_transparent = True
render.image_settings.file_format = 'PNG'
render.image_settings.color_mode = 'RGBA'
render.filepath = out
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.03
scene.cycles.max_bounces = 6
scene.view_settings.view_transform = 'Standard'
bpy.ops.render.render(write_still=True)
