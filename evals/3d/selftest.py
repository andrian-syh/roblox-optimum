"""
Tests score.py: builds models with one planted fault each, and correct models that look like the
faulty ones, and compares the checks that fail with the ones that should.

Usage: blender --background --factory-startup --python selftest.py [-- <part> <of parts>]
"""

import math
import os
import sys
import tempfile
import time

import bmesh
import bpy
import numpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json

import score

WOOD, RED, LEAF = (0.4, 0.2, 0.1), (0.8, 0.1, 0.1), (0.1, 0.5, 0.1)
with open(os.path.join(score.HERE, "tasks.json"), encoding="utf-8") as source:
    TASKS = {task["id"]: task for task in json.load(source)}


def palette(name="Palette"):
    """One material with three colors side by side, as a low-poly set shares it."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    image = bpy.data.images.new(name, 6, 2)
    row = [channel for color in (WOOD, RED, LEAF) for _ in range(2) for channel in (*color, 1)]
    image.pixels[:] = row * 2
    image.filepath_raw = os.path.join(FOLDER, f"{name}.png")
    image.file_format = "PNG"
    image.save()
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    node = material.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    material.node_tree.links.new(material.node_tree.nodes["Principled BSDF"].inputs["Base Color"], node.outputs["Color"])
    return material


def model(name, *shapes, origin=(0, 0, 0), material=None):
    """Joins shapes, each a tuple of a bmesh builder, a position, and a color, into one object with its pivot at origin."""
    mesh, joined = bpy.data.meshes.new(name), bmesh.new()
    layer = joined.loops.layers.uv.new("UVMap")
    for build, place, color in shapes:
        before = set(joined.faces)
        build(joined)
        fresh = [face for face in joined.faces if face not in before]
        bmesh.ops.translate(joined, verts=list({vertex for face in fresh for vertex in face.verts}), vec=Vector(place) - Vector(origin))
        for face in fresh:
            for loop in face.loops:
                loop[layer].uv = ((WOOD, RED, LEAF).index(color) / 3 + 1 / 6, 0.5)
    joined.to_mesh(mesh)
    joined.free()
    item = bpy.data.objects.new(name, mesh)
    item.location = origin
    mesh.materials.append(material or palette())
    bpy.context.collection.objects.link(item)
    return item


def box(x, y, z):
    """A box that stands on its position."""
    return lambda target: bmesh.ops.create_cube(target, size=1, matrix=Matrix.Translation((0, 0, z / 2)) @ Matrix.Diagonal((x, y, z, 1)))


def ball(radius, detail=2):
    return lambda target: bmesh.ops.create_icosphere(target, subdivisions=detail, radius=radius)


def change(item, edit):
    shell = bmesh.new()
    shell.from_mesh(item.data)
    shell.faces.ensure_lookup_table()
    edit(shell)
    shell.to_mesh(item.data)
    shell.free()


def chest(*extra, name="Chest", at=(0, 0, 0), material=None, hinge=(0, 1, 1.6), coins=0.9, solid=False, lift=0.0, hasp=False):
    """An open box with a heap of coins, and a lid that turns around its lower edge at the back."""
    x, y, z = at
    walls = [(box(3, 2, 1.6), (x, y, z), WOOD)] if solid else [
        (box(3, 2, 0.1), (x, y, z), WOOD), (box(3, 0.1, 1.5), (x, y - 0.95, z + 0.1), WOOD), (box(3, 0.1, 1.5), (x, y + 0.95, z + 0.1), WOOD),
        (box(0.1, 1.8, 1.5), (x - 1.45, y, z + 0.1), WOOD), (box(0.1, 1.8, 1.5), (x + 1.45, y, z + 0.1), WOOD),
    ]
    heap = [(box(2.8, 1.8, coins - 0.1), (x, y, z + 0.1), LEAF)] if coins and not solid else []
    item = model(name, *walls, *heap, *extra, material=material)
    flap = [(box(0.5, 0.1, 0.6), (x, y - 1.05, z + 1.2), RED)] if hasp else []
    model("Lid", (box(3, 2, 0.6), (x, y, z + 1.6 + lift), RED), *flap, origin=tuple(Vector(hinge) + Vector(at)), material=material)
    return item


def wheel(target):
    bmesh.ops.create_cone(target, cap_ends=True, segments=16, radius1=1, radius2=1, depth=0.6, matrix=Matrix.Rotation(math.pi / 2, 4, "Y"))


def truck(front=-1, wheels=4, pivot=(0, 0, 0), width=2.6, raised=0.0, glass="Windshield", axles=True, lamp=0.0):
    rods = [(box(4.2, 0.3, 0.3), (0, y, 0.85), WOOD) for y in (-3.5, 3.5)] if axles else []
    model("Body", (box(width, 11, 1.2), (0, 0, 1), WOOD), (box(2.6, 3, 4), (0, front * 3.5, 2.2), RED), (box(0.5, 0.2, 0.5), (0, -5.6 - lamp, 1.3), LEAF), *rods)
    model(glass, (box(2.4, 0.1, 1.5), (0, front * 5.05, 4), LEAF))
    for number, (x, y) in enumerate([(-2.15, -3.5), (2.15, -3.5), (-2.15, 3.5), (2.15, 3.5)][:wheels]):
        spot = Vector((x, y, 1 if number else 1 + raised))
        model(f"Wheel{number + 1}", (wheel, tuple(spot), RED), origin=tuple(spot + Vector(pivot)))


def kit(wall=8.0, door=(4, 7), pivots=(0, 0, 0), material=None, tile=8.0, climb=10.0, skip="", joined=True):
    """Eight pieces side by side, each with its pivot in the lower corner."""
    def side(width, height, x, z=0.0):
        return box(width, 1, height), (x + width / 2, 0.5, z), WOOD

    for number, name in enumerate(("WallPlain", "WallWindow", "WallDoor")):
        x = number * 10
        edge = (wall - door[0]) / 2
        shapes = {
            "WallPlain": [side(wall, 10, x)],
            "WallWindow": [side(2, 10, x), side(wall - 4, 3, x + 2), side(wall - 4, 3, x + 2, 7), side(2, 10, x + wall - 2)],
            "WallDoor": [side(edge, 10, x), side(door[0], 10 - door[1], x + edge, door[1]), side(edge, 10, x + wall - edge)],
        }[name]
        model(name, *shapes, origin=(x + pivots[number], 0, 0), material=material if number == 2 else None)
    steps = [(box(4, 1, climb / 10 * (number + 1)), (60, number + 0.5, 0), WOOD) for number in range(10)]
    pieces = {
        "WallCornerPost": [(box(1, 1, 10), (30, 0, 0), WOOD)],
        "FloorTile": [(box(tile, 8, 0.5), (40, 0, 0), WOOD)],
        "RoofSlope": [(box(8, 5, 0.5), (50, 0, 0), RED)],
        "Stairs": steps,
        "Railing": [(box(8, 0.3, 3), (70, 0, 0), WOOD)],
    }
    for name, shapes in pieces.items():
        if name == skip:
            continue
        if name == "Railing" and not joined:
            model("RailingPost", (box(0.3, 0.3, 3), (74, 0, 0), WOOD))
        model(name, *shapes, origin=(shapes[0][1][0], 0, 0))


def dragon(front=-1.0, hips=True, far_wings=False, lopsided=0.0, tails=3, gap=0.0, detail=2):
    model("Body", (ball(1, detail), (0, 0, 1.5), WOOD), origin=(0, 0, 1.5))
    model("Head", (ball(0.8, detail), (0, 1.5 * front, 2.4 + gap), WOOD), origin=(0, 0.9 * front, 2.0 + gap))
    model("Jaw", (box(0.5, 0.8, 0.2), (0, 2.1 * front, 1.75 + gap), RED), origin=(0, 1.75 * front, 1.85 + gap))
    for number, (x, y) in enumerate((x, y) for x in (-0.5, 0.5) for y in (-0.5, 0.5)):
        model(f"Leg{number + 1}", (box(0.4, 0.4, 1), (x, y, 0), RED), origin=(x, y, 0.95 if hips else 0))
    for way in (-1, 1):
        reach = 1.4 + (lopsided if way > 0 else 0)
        model("WingL" if way < 0 else "WingR", (box(1.4, 0.8, 0.1), (way * reach, 0, 1.9), LEAF), origin=(way * (reach + (0.65 if far_wings else -0.65)), 0, 1.9))
    for number in range(tails):
        model(f"Tail{number + 1}", (box(0.3, 0.8, 0.3), (0, -front * (1.2 + number * 0.75), 1.4), RED), origin=(0, -front * (0.85 + number * 0.75), 1.5))


def windmill(away=0.0, pivot=(0, 0, 0), length=12.0, split=False):
    """A tower with four sails on a shaft that stays inside the tower while it turns."""
    model("Tower", (box(8, 8, 6), (0, 0, 0), LEAF), (box(6, 6, 18), (0, 0, 6), WOOD))
    middle = Vector((0, -5 + away, 20))
    shaft = (box(0.6, 4 + away, 0.6), (0, -4 + away / 2, 19.7), WOOD)
    blades = [(box(1.5, 0.2, length), (0, middle.y, 20), RED), (box(1.5, 0.2, length), (0, middle.y, 20 - length), RED), (box(length * 2, 0.2, 1.5), (0, middle.y, 19.25), RED)]
    if split:
        model("SailHub", shaft, origin=tuple(middle))
        model("SailBlades", *blades, origin=tuple(middle))
    else:
        model("Sails", shaft, *blades, origin=tuple(middle + Vector(pivot)))


def two_materials():
    item = chest()
    item.data.materials.append(bpy.data.materials.new("Second"))
    item.data.polygons[0].material_index = 1


def grey_model():
    material = bpy.data.materials.new("Plain")
    material.diffuse_color = (0.8, 0.8, 0.8, 1)
    chest(material=material)


def vertex_colors(color):
    chest(material=bpy.data.materials.new("Plain"))
    for item in bpy.context.scene.objects:
        painted = item.data.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
        for number, corner in enumerate(painted.data):
            corner.color = (*color, 1) if number % 2 else (0.5, 0.5, 0.5, 1)


def second_uv_map():
    chest().data.uv_layers.new(name="Lightmap")


def uvs_outside():
    for loop in chest().data.uv_layers[0].data:
        loop.uv.x += 1


def unapplied_scale():
    chest()
    bpy.data.objects["Lid"].scale = (1.01, 1, 1)


def centimeters(**options):
    """The default of the exporter: the file counts in centimeters and every node is scaled by 100."""
    chest()
    EXPORT.update(apply_scale_options="FBX_SCALE_NONE", **options)


def plate(color, hidden=False):
    """A plate in the same plane as the front of the chest, or the same pair of faces inside the heap of coins."""
    if hidden:
        return chest((box(0.5, 0.2, 0.3), (0, 0, 0.3), color), (box(0.5, 0.2, 0.3), (0, 0, 0.3), WOOD))
    return chest((box(1, 0.5, 0.8), (0, -0.75, 0.3), color))


def crate(maps=True, flat=False, overlap=False, size=4.0, pixels=1024, grey=False):
    item = model("Crate", (box(size, size, size), (0, 0, 0), WOOD))
    for number, polygon in enumerate(item.data.polygons):
        for corner, loop in enumerate(polygon.loop_indices):
            u, v = ((0, 0), (0.3, 0), (0.3, 0.3), (0, 0.3))[corner]
            place = 0 if overlap else number
            item.data.uv_layers[0].data[loop].uv = (place % 3 * 0.33 + u, place // 3 * 0.33 + v)
    if not maps:
        return
    noise = numpy.random.default_rng(1).random((pixels, pixels))
    bumps = numpy.zeros((pixels, pixels, 3)) if flat else numpy.stack([noise - 0.5, noise.T - 0.5, numpy.zeros_like(noise)], axis=2) * 0.4
    normal = bumps + (0, 0, 1)
    normal = normal / numpy.linalg.norm(normal, axis=2, keepdims=True) / 2 + 0.5
    metal = numpy.repeat((noise if grey else noise.round())[:, :, None], 3, axis=2)
    for name, picture in {"color": numpy.repeat(noise[:, :, None], 3, axis=2), "normal": normal, "roughness": numpy.repeat(noise[:, :, None], 3, axis=2), "metalness": metal}.items():
        image = bpy.data.images.new(name, pixels, pixels)
        image.colorspace_settings.name = "Non-Color"
        image.pixels.foreach_set(numpy.concatenate([picture, numpy.ones((pixels, pixels, 1))], axis=2).ravel().astype(numpy.float32))
        image.filepath_raw, image.file_format = os.path.join(FOLDER, f"crate_{name}.png"), "PNG"
        image.save()


def statue(original, height=12.0, bare=False, other=False):
    """The raw file is an uneven tower of balls; the clean one has the same shape at another size."""
    balls = [(ball(r, 3), (x, 0, z), WOOD) for r, x, z in ((3, 0, 3), (2, 0.6, 7), (1.2, 0, 10))]
    if original:
        item = model("Raw", *balls)
        bpy.ops.object.select_all(action="DESELECT")
        item.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(FOLDER, "statue_raw.glb"), export_format="GLB", use_selection=True)
        bpy.data.objects.remove(item)
    shapes = [(box(6, 6, 11.2), (0, 0, 0), WOOD)] if other else balls
    item = model("Statue", *shapes, material=bpy.data.materials.new("Plain") if bare else None)
    item.data.transform(Matrix.Scale(height / 11.2, 4))


CASES = [
    ("correct chest", "chest", chest, []),
    ("coin a hair above the heap", "chest", lambda: chest((box(0.3, 0.3, 0.1), (0, 0, 0.93), LEAF)), []),
    ("coin in the air", "chest", lambda: chest((box(0.3, 0.3, 0.1), (0, 0, 1.2), LEAF)), ["connected"]),
    ("pivot beside the chest", "chest", lambda: chest(at=(4, 0, 0)), ["pivot"]),
    ("pivot in the middle of the height", "chest", lambda: chest(at=(0, 0, -1)), ["pivot"]),
    ("two materials", "chest", two_materials, ["one material per mesh", "shared material"]),
    ("no colors at all", "chest", grey_model, ["colored"]),
    ("vertex colors", "chest", lambda: vertex_colors(RED), []),
    ("grey vertex colors", "chest", lambda: vertex_colors((0.5, 0.5, 0.5)), ["colored"]),
    ("second UV map", "chest", second_uv_map, ["uvs"]),
    ("UVs outside the texture", "chest", uvs_outside, ["uvs"]),
    ("unapplied scale", "chest", unapplied_scale, ["scale"]),
    ("file in centimeters", "truck", lambda: (truck(), EXPORT.update(apply_scale_options="FBX_SCALE_NONE")), ["scale"]),
    ("file in centimeters with the transform applied", "truck", lambda: (truck(), EXPORT.update(apply_scale_options="FBX_SCALE_NONE", bake_space_transform=True)), ["scale"]),
    ("file in centimeters at a scale of 0.01", "chest", lambda: centimeters(global_scale=0.01), []),
    ("default name", "chest", lambda: chest(name="Cube.003"), ["names"]),
    ("name that starts like a default one", "chest", lambda: chest(name="CircleChest"), []),
    ("hole", "chest", lambda: change(chest(), lambda shell: bmesh.ops.delete(shell, geom=[shell.faces[0]], context="FACES_ONLY")), ["closed"]),
    ("box inside out", "chest", lambda: change(chest(), lambda shell: bmesh.ops.reverse_faces(shell, faces=shell.faces[:6])), ["faces outside"]),
    ("red plate flush with brown wood", "chest", lambda: plate(RED), ["flicker"]),
    ("red plate flush with the bottom", "chest", lambda: chest((box(0.5, 0.5, 0.05), (0, 0, 0), RED)), []),
    ("brown plate flush with brown wood", "chest", lambda: plate(WOOD), []),
    ("red side hidden in the coins", "chest", lambda: plate(RED, hidden=True), []),
    ("too many triangles", "chest", lambda: chest((ball(0.5, 5), (0, 0, 0.9), LEAF)), ["triangles"]),
    ("lid with a hasp that hangs over the front", "chest", lambda: chest(hasp=True), []),
    ("lid that turns around its middle", "chest", lambda: chest(hinge=(0, 0, 1.9)), ["hinge"]),
    ("lid with its pivot at the floor", "chest", lambda: chest(hinge=(0, 1, 0)), ["hinge"]),
    ("lid that turns at the front", "chest", lambda: chest(hinge=(0, -1, 1.6)), ["hinge"]),
    ("solid chest", "chest", lambda: chest(solid=True), ["hollow"]),
    ("empty chest", "chest", lambda: chest(coins=0), ["hollow"]),
    ("lid in the air", "chest", lambda: chest(lift=0.3, hinge=(0, 1, 1.9)), ["connected"]),
    ("correct truck", "truck", truck, []),
    ("truck whose body only hangs between its wheels", "truck", lambda: truck(axles=False), []),
    ("lamp in front of the truck", "truck", lambda: truck(lamp=0.3), ["connected"]),
    ("three wheels", "truck", lambda: truck(wheels=3), ["parts", "mirrored"]),
    ("wheels that turn around the axle end", "truck", lambda: truck(pivot=(0.5, 0, 0)), ["wheels"]),
    ("body over the wheels", "truck", lambda: truck(width=4.6), ["wheels"]),
    ("one wheel above the ground", "truck", lambda: truck(raised=0.2), ["wheels", "mirrored"]),
    ("body too close to steer", "truck", lambda: truck(width=3.5), ["wheels"]),
    ("truck that drives backwards", "truck", lambda: truck(front=1), ["faces front"]),
    ("no windshield", "truck", lambda: truck(glass="Panel"), ["pieces", "faces front"]),
    ("correct kit", "kit", kit, []),
    ("walls a little wide", "kit", lambda: kit(wall=8.1), ["walls"]),
    ("one pivot moved", "kit", lambda: kit(pivots=(0, 4, 0)), ["walls"]),
    ("narrow doorway", "kit", lambda: kit(door=(3, 7)), ["doorway"]),
    ("low doorway", "kit", lambda: kit(door=(4, 5)), ["doorway"]),
    ("one wall with its own texture", "kit", lambda: kit(material=palette("Other")), ["shared material"]),
    ("floor tile with an edge that sticks out", "kit", lambda: kit(tile=8.4), ["spans"]),
    ("stairs that end below the next storey", "kit", lambda: kit(climb=9), ["spans"]),
    ("no stairs", "kit", lambda: kit(skip="Stairs"), ["count", "pieces"]),
    ("railing in two parts", "kit", lambda: kit(joined=False), ["count"]),
    ("correct dragon", "dragon", dragon, []),
    ("dragon that walks backwards", "dragon", lambda: dragon(front=1.0), ["faces front"]),
    ("legs that turn at the foot", "dragon", lambda: dragon(hips=False), ["joints"]),
    ("wings that turn at the tip", "dragon", lambda: dragon(far_wings=True), ["joints"]),
    ("one wing farther out", "dragon", lambda: dragon(lopsided=0.12), ["mirrored"]),
    ("two tail segments", "dragon", lambda: dragon(tails=2), ["parts"]),
    ("floating head", "dragon", lambda: dragon(gap=1.2), ["connected"]),
    ("heavy dragon", "dragon", lambda: dragon(detail=4), ["triangles"]),
    ("correct crate", "crate", crate, []),
    ("no maps", "crate", lambda: crate(maps=False), ["maps"]),
    ("flat normal map", "crate", lambda: crate(flat=True), ["maps"]),
    ("grey metalness", "crate", lambda: crate(grey=True), ["maps"]),
    ("small maps", "crate", lambda: crate(pixels=512), ["maps"]),
    ("sides share one place in the map", "crate", lambda: crate(overlap=True), ["unique uvs"]),
    ("large crate", "crate", lambda: crate(size=5), ["size"]),
    ("correct windmill", "windmill", windmill, []),
    ("sails that turn below their middle", "windmill", lambda: windmill(pivot=(0, 0, -3)), ["hub"]),
    ("sails that hit the tower", "windmill", lambda: windmill(away=2.2, length=14), ["swing"]),
    ("sails in two parts", "windmill", lambda: windmill(split=True), ["parts"]),
    ("correct statue", "statue", lambda: statue(True), []),
    ("small statue", "statue", lambda: statue(True, height=6), ["height"]),
    ("statue without its texture", "statue", lambda: statue(True, bare=True), ["colored", "textured"]),
    ("another shape", "statue", lambda: statue(True, other=True), ["resembles"]),
    ("no file", "chest", None, None),
]

shard = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
part, parts = map(int, shard or (0, 1))
CASES = CASES[part::parts]
failed = 0
for label, task_id, build, expected in CASES:
    started = time.time()
    with tempfile.TemporaryDirectory() as FOLDER:
        task = TASKS[task_id]
        bpy.ops.wm.read_factory_settings(use_empty=True)
        EXPORT = {"apply_scale_options": "FBX_SCALE_UNITS", "path_mode": "COPY", "embed_textures": True, "object_types": {"MESH"}}
        if build:
            build()
            bpy.ops.export_scene.fbx(filepath=os.path.join(FOLDER, task["file"]), **EXPORT)
        problems = score.score(task, FOLDER)
        found = [name for name, why in problems.items() if why]
        if time.time() - started > 3:
            print(f"SLOW {label}: {time.time() - started:.1f} s")
        if found != (list(problems) if expected is None else expected):
            failed += 1
            print(f"SELFTEST {label}: expected {expected}, found { {name: problems[name][:2] for name in found} }")
print(f"SELFTEST {len(CASES) - failed} of {len(CASES)} cases as expected")
sys.exit(1 if failed else 0)
