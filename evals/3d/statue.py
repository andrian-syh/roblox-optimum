"""
Writes the input of the statue task: a robed figure on a pedestal with the faults that meshes from
AI generators have. It is far too dense and has three materials, a second UV map, holes, loose
crumbs, an unapplied scale, and a place far from the origin. The result is the same every time.

Usage: blender --background --factory-startup --python statue.py -- <statue_raw.glb>
"""

import math
import random
import sys

import bmesh
import bpy
import numpy
from mathutils import Matrix, Vector, noise

SIZE = 512
STONE, MOSS, GOLD = (0.62, 0.6, 0.56), (0.3, 0.34, 0.24), (0.85, 0.62, 0.15)


def material(name, color, rough):
    """A material with its own speckled texture."""
    dust = numpy.random.default_rng(len(name)).normal(0, 0.05, (SIZE, SIZE, 1))
    picture = numpy.concatenate([numpy.clip(numpy.array(color) + dust, 0, 1), numpy.ones((SIZE, SIZE, 1))], axis=2)
    image = bpy.data.images.new(name, SIZE, SIZE)
    image.pixels.foreach_set(picture.ravel().astype(numpy.float32))
    image.pack()
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    shader = result.node_tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = rough
    node = result.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    result.node_tree.links.new(shader.inputs["Base Color"], node.outputs["Color"])
    return result


def shape(build):
    bpy.ops.object.select_all(action="DESELECT")
    build()
    return bpy.context.object


def robe():
    """A tapering tube with folds."""
    shell = bmesh.new()
    rings = []
    for step in range(25):
        height = step / 24
        width = 1.5 - 0.75 * height + 0.25 * math.sin(height * 3)
        ring = []
        for side in range(48):
            turn = side / 48 * math.tau
            reach = width * (1 + 0.07 * math.sin(turn * 9) * (1 - height))
            ring.append(shell.verts.new((reach * math.cos(turn), reach * 0.8 * math.sin(turn), 1.4 + 5 * height)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        for side in range(48):
            shell.faces.new((lower[side - 1], lower[side], upper[side], upper[side - 1]))
    shell.faces.new(reversed(rings[0]))
    shell.faces.new(rings[-1])
    mesh = bpy.data.meshes.new("Robe")
    shell.to_mesh(mesh)
    item = bpy.data.objects.new("Robe", mesh)
    bpy.context.collection.objects.link(item)
    bpy.context.view_layer.objects.active = item
    item.select_set(True)


def build():
    random.seed(7)
    parts = [
        shape(robe),
        shape(lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.1, depth=1.1, location=(0, 0, 0.55))),
        shape(lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.8, depth=0.6, location=(0, 0, 1.3))),
        shape(lambda: bpy.ops.mesh.primitive_uv_sphere_add(radius=0.75, location=(0, -0.1, 7.2))),
        shape(lambda: bpy.ops.mesh.primitive_torus_add(major_radius=0.62, minor_radius=0.16, location=(0, -0.05, 7.75))),
        shape(lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.11, depth=6.6, location=(1.5, -0.9, 4.6))),
        shape(lambda: bpy.ops.mesh.primitive_uv_sphere_add(radius=0.32, location=(1.5, -0.9, 7.9))),
    ]
    for side in (-1, 1):
        start, end = Vector((side * 0.8, -0.1, 6)), Vector((side * 1.5, -0.9, 4.6))
        turn = (end - start).to_track_quat("Z", "Y").to_euler()
        parts.append(shape(lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.33, depth=(end - start).length + 0.3, location=(start + end) / 2, rotation=turn)))
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    item = bpy.context.object
    item.name = "node_0"
    remesh = item.modifiers.new("Remesh", "REMESH")
    remesh.mode, remesh.voxel_size = "VOXEL", 0.07
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    for vertex in item.data.vertices:
        vertex.co += vertex.normal * 0.035 * noise.noise(vertex.co * 2.5)
    return item


def damage(item):
    """Assigns three materials by height, then adds holes, crumbs, and a second UV map."""
    for name, color, rough in (("material_0", STONE, 0.9), ("material_1", MOSS, 1.0), ("material_2", GOLD, 0.35)):
        item.data.materials.append(material(name, color, rough))
    for polygon in item.data.polygons:
        x, _, z = polygon.center
        staff = x > 1.2 and z > 1.8
        polygon.material_index = 2 if 7.6 < z or (staff and z > 7.4) else 1 if z < 1.6 or staff else 0
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.002)
    bpy.ops.object.mode_set(mode="OBJECT")
    item.data.uv_layers.new(name="UVMap.001")
    shell = bmesh.new()
    shell.from_mesh(item.data)
    shell.faces.ensure_lookup_table()
    torn = {shell.faces[random.randrange(len(shell.faces))] for _ in range(30)}
    torn |= {face for face in shell.faces if face.calc_center_median().z < 0.02 and face.calc_center_median().length < 0.9}
    bmesh.ops.delete(shell, geom=list(torn), context="FACES")
    for _ in range(12):
        place = Vector((random.uniform(-2.5, 2.5), random.uniform(-2.5, 2.5), random.uniform(2, 8)))
        bmesh.ops.create_icosphere(shell, subdivisions=1, radius=random.uniform(0.03, 0.07), matrix=Matrix.Translation(place))
    shell.to_mesh(item.data)
    item.scale = (0.01, 0.01, 0.01)
    item.location = (3.2, -1.7, 0.4)


bpy.ops.wm.read_factory_settings(use_empty=True)
statue = build()
damage(statue)
statue.select_set(True)
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format="GLB", use_selection=True)
statue.data.calc_loop_triangles()
print("STATUE", len(statue.data.loop_triangles), "triangles")
