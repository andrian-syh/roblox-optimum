"""
Draws one picture of a 3D result from four sides, with a figure of 5 studs for scale, on the same
floor and in the same light for every side of a comparison. Workbench draws like a game, so faces
in one plane only show when their colors differ. Separate maps need the light of Cycles.

Usage: blender --background --factory-startup --python render.py -- <task id> <result folder> <picture.png>
"""

import math
import os
import sys

import bpy
import numpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score

SIZE = 480
VIEWS = ((-90, 12), (-45, 28), (135, 28), (-60, 62))
MAPS = {"color": "Base Color", "roughness": "Roughness", "metalness": "Metallic"}


def paint(name, color):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 0.9
    return material


def box(name, size, place, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=place)
    item = bpy.context.object
    item.name, item.scale = name, size
    item.data.materials.append(material)
    painted = item.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for spot in painted.data:
        spot.color = material.diffuse_color


def use_maps(result):
    """Studio takes separate maps for a SurfaceAppearance, and an FBX carries only the color, so the others are added here."""
    found = {name: os.path.join(result.folder, f"crate_{name}.png") for name in (*MAPS, "normal")}
    if not all(map(os.path.exists, found.values())):
        return False
    material = bpy.data.materials.new("Maps")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    for name, path in found.items():
        node = nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(path)
        if name != "color":
            node.image.colorspace_settings.name = "Non-Color"
        if name == "normal":
            bend = nodes.new("ShaderNodeNormalMap")
            links.new(bend.inputs["Color"], node.outputs["Color"])
            links.new(nodes["Principled BSDF"].inputs["Normal"], bend.outputs["Normal"])
        else:
            links.new(nodes["Principled BSDF"].inputs[MAPS[name]], node.outputs["Color"])
    for item in result.objects:
        item.data.materials.clear()
        item.data.materials.append(material)
    return True


def show_textures(result):
    """Workbench draws the active image of a material, which has to be the color and not another map."""
    for material in {slot.material for item in result.objects for slot in item.material_slots if slot.material}:
        image = score.base_image(material)
        if image:
            material.node_tree.nodes.active = next(node for node in material.node_tree.nodes if node.type == "TEX_IMAGE" and node.image == image)


def spread_out(result):
    """Sets the models of a kit in rows of three, because a file may keep them all in one place."""
    boxes = {item: score.bounds(result.points[item.name]) for item in result.objects}
    width, depth = (max(high[axis] - low[axis] for low, high in boxes.values()) + 2 for axis in (0, 1))
    for number, (item, (low, high)) in enumerate(boxes.items()):
        place = Vector((number % 3 * width, number // 3 * depth, 0))
        item.matrix_world.translation += place - Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))


def open_up(result, show):
    """Turns a part around its pivot, such as a lid, in the direction that lifts it."""
    for item in result.named(show["part"])[:1]:
        pivot, points = item.matrix_world.translation.copy(), result.points[item.name]
        ways = [show["degrees"], -show["degrees"]]
        up = max(ways, key=lambda degrees: sum(point.z for point in score.turned(points, pivot, show["axis"].upper(), degrees)))
        item.matrix_world = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(up), 4, show["axis"].upper()) @ Matrix.Translation(-pivot) @ item.matrix_world


def main(task_id: str, folder: str, picture: str) -> None:
    task = score.find_task(task_id)
    result = score.Result(folder, task["file"])
    has_maps = use_maps(result)
    show_textures(result)
    if task["checks"]["connected"] == "object":
        spread_out(result)
    bpy.context.view_layer.update()
    low, high = score.bounds([item.matrix_world @ vertex.co for item in result.objects for vertex in item.data.vertices])
    middle, reach = (low + high) / 2, (high - low).length / 2
    box("Figure", (2, 1, 5), (high.x + 2.5, middle.y, low.z + 2.5), paint("Figure", (0.1, 0.25, 0.7)))
    box("Floor", (400, 400, 1), (0, 0, low.z - 0.5), paint("Floor", (0.8, 0.8, 0.8)))

    scene = bpy.context.scene
    scene.render.engine = "CYCLES" if has_maps else "BLENDER_WORKBENCH"
    scene.cycles.samples, scene.cycles.use_denoising = 24, True
    shading = scene.display.shading
    textured = any(score.base_image(slot.material) for item in result.objects for slot in item.material_slots)
    painted = any(item.data.color_attributes for item in result.objects)
    shading.light, shading.color_type = "STUDIO", "VERTEX" if painted and not textured else "TEXTURE"
    shading.show_shadows = shading.show_cavity = True
    shading.shadow_intensity = 0.35
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.85, 1, 1)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.7
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 2.5, 0.2, (0.8, 0.1, -0.5)
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    scene.collection.objects.link(sun)
    scene.collection.objects.link(camera)
    scene.camera = camera

    sheet = numpy.zeros((SIZE * 2, SIZE * 2, 4), dtype=numpy.float32)
    for number, (turn, height) in enumerate(VIEWS):
        if number == 2 and "show" in task:
            open_up(result, task["show"])
            turn, height = -60, 45
        turn, height = math.radians(turn), math.radians(height)
        away = Vector((math.cos(turn) * math.cos(height), math.sin(turn) * math.cos(height), math.sin(height)))
        camera.location = middle + away * reach * 3.1
        camera.rotation_euler = (-away).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{picture}.{number}.png"
        bpy.ops.render.render(write_still=True)
        row, column = 1 - number // 2, number % 2
        sheet[row * SIZE : (row + 1) * SIZE, column * SIZE : (column + 1) * SIZE] = score.pixels(bpy.data.images.load(scene.render.filepath))
        os.remove(scene.render.filepath)
    image = bpy.data.images.new("Sheet", SIZE * 2, SIZE * 2)
    image.pixels.foreach_set(sheet.ravel())
    image.filepath_raw, image.file_format = picture, "PNG"
    image.save()


if __name__ == "__main__":
    main(*sys.argv[sys.argv.index("--") + 1 :])
