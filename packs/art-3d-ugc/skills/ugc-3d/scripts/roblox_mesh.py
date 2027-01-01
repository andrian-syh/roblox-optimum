"""
Measures 3D models for Roblox, names their faults, and draws them from four sides.

blender -b --factory-startup -P roblox_mesh.py -- <model> <report.json> [picture.png]
Reads .blend, .glb, .gltf, .fbx, and .obj. Never saves or changes the model.
"""

import json
import math
import os
import re
import struct
import sys
from collections import Counter, defaultdict
from typing import NamedTuple

import bmesh
import bpy
import numpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

WELD_DISTANCE = 0.0001
TOUCH = 0.05
NEAR = 0.5
SAME_PLANE = 0.002
SHOWN = 6
PIXELS = {}


class Shell(NamedTuple):
    """One connected piece of a mesh, in world space. A solid one is closed, with every face turned outward."""
    owner: str
    points: list
    faces: list
    looks: list
    low: Vector
    high: Vector
    tree: BVHTree
    solid: bool
    turned: bool


def fbx_unit(path: str) -> float:
    """Centimeters in one unit of an FBX file. Studio reads one unit as one stud and ignores the number, Blender applies it."""
    with open(path, "rb") as source:
        data = source.read()
    if data.startswith(b"Kaydara FBX Binary"):
        found = re.search(rb"UnitScaleFactor.{0,40}?NumberS....D(.{8})", data, re.DOTALL)
        return struct.unpack("<d", found[1])[0] if found else 100.0
    found = re.search(rb'"UnitScaleFactor".*,\s*([0-9.eE+-]+)\s*$', data, re.MULTILINE)
    return float(found[1]) if found else 100.0


def load_source(path: str) -> None:
    extension = os.path.splitext(path)[1].lower()
    if extension == ".blend":
        bpy.ops.wm.open_mainfile(filepath=path, use_scripts=False)
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if extension in {".glb", ".gltf"}:
        bpy.ops.import_scene.gltf(filepath=path)
    elif extension == ".fbx":
        bpy.ops.wm.fbx_import(filepath=path)
    elif extension == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        raise ValueError(f"unsupported source: {path}")


def welded_edges(mesh: bpy.types.Mesh) -> tuple[Counter, list]:
    """Counts the faces at each edge after welding, and returns the welded corners of each face."""
    shell = bmesh.new()
    try:
        shell.from_mesh(mesh)
        twins = bmesh.ops.find_doubles(shell, verts=shell.verts, dist=WELD_DISTANCE)["targetmap"]
        corners = [[twins.get(vertex, vertex).index for vertex in face.verts] for face in shell.faces]
    finally:
        shell.free()
    edges = (frozenset((face[i - 1], face[i])) for face in corners for i in range(len(face)))
    return Counter(edge for edge in edges if len(edge) == 2), corners


def count_influences(source: bpy.types.Object, mesh: bpy.types.Mesh) -> int | None:
    rig = source.find_armature()
    if rig is None:
        return None
    deforming = {bone.name for bone in rig.data.bones if bone.use_deform}
    bone_groups = {group.index for group in source.vertex_groups if group.name in deforming}
    return max(
        (sum(g.weight > 0 and g.group in bone_groups for g in vertex.groups) for vertex in mesh.vertices),
        default=0,
    )


def shader_of(material: bpy.types.Material | None) -> bpy.types.Node | None:
    tree = material.node_tree if material else None
    return next((node for node in tree.nodes if node.type == "BSDF_PRINCIPLED"), None) if tree else None


def images_of(material: bpy.types.Material | None) -> list:
    tree = material.node_tree if material else None
    return [node.image for node in tree.nodes if node.type == "TEX_IMAGE" and node.image] if tree else []


def look_reader(mesh: bpy.types.Mesh):
    """Returns a function that gives the color a player sees on a face: painted, from the texture, or from the material."""
    painted = mesh.color_attributes.active_color
    layer = mesh.uv_layers.active

    def read(polygon) -> tuple:
        if painted:
            spots = polygon.loop_indices if painted.domain == "CORNER" else polygon.vertices
            return tuple(sum(painted.data[i].color[channel] for i in spots) / len(spots) for channel in range(3))
        material = mesh.materials[polygon.material_index] if polygon.material_index < len(mesh.materials) else None
        images = images_of(material)
        if images and layer and images[0].size[0]:
            image = images[0]
            if image.name not in PIXELS:
                PIXELS[image.name] = numpy.empty(len(image.pixels), dtype=numpy.float32)
                image.pixels.foreach_get(PIXELS[image.name])
            u, v = (sum(layer.data[i].uv[axis] for i in polygon.loop_indices) / polygon.loop_total % 1 for axis in (0, 1))
            start = (int(v * image.size[1]) * image.size[0] + int(u * image.size[0])) * image.channels
            return tuple(PIXELS[image.name][start : start + 3].tolist())
        shader = shader_of(material)
        return tuple(shader.inputs["Base Color"].default_value[:3]) if shader else (1.0, 1.0, 1.0)

    return read


def split_shells(source: bpy.types.Object, mesh: bpy.types.Mesh, edges: Counter, corners: list) -> list[Shell]:
    """Separates the connected pieces of a mesh. Where more than two faces meet at an edge, pieces only touch."""
    leader = list(range(len(corners)))

    def find(index: int) -> int:
        while leader[index] != index:
            leader[index] = leader[leader[index]]
            index = leader[index]
        return index

    first = {}
    for number, face in enumerate(corners):
        for i in range(len(face)):
            edge = frozenset((face[i - 1], face[i]))
            if edges[edge] <= 2 and len(edge) == 2:
                leader[find(number)] = find(first.setdefault(edge, number))
    look = look_reader(mesh)
    groups = defaultdict(list)
    for number, (polygon, face) in enumerate(zip(mesh.polygons, corners)):
        groups[find(number)].append((polygon, face))
    shells = []
    for group in groups.values():
        used = {index: place for place, index in enumerate(dict.fromkeys(index for _, face in group for index in face))}
        points = [source.matrix_world @ mesh.vertices[index].co for index in used]
        faces = [tuple(used[index] for index in face) for _, face in group if len(set(face)) > 2]
        low, high = (Vector(pick(point[axis] for point in points) for axis in range(3)) for pick in (min, max))
        directed = Counter((face[i - 1], face[i]) for face in faces for i in range(len(face)))
        closed = all(directed[b, a] + count == 2 for (a, b), count in directed.items())
        even = closed and max(directed.values(), default=0) == 1
        middle = (low + high) / 2
        volume = sum((points[face[0]] - middle).dot((points[face[i]] - middle).cross(points[face[i + 1]] - middle)) for face in faces for i in range(1, len(face) - 1))
        outward = volume * (-1 if source.matrix_world.is_negative else 1) > 0
        shells.append(Shell(
            source.name, points, faces, [look(polygon) for polygon, face in group if len(set(face)) > 2],
            low, high, BVHTree.FromPolygons(points, faces), even and outward, closed and not (even and outward),
        ))
    return shells


def is_inside(point: Vector, tree: BVHTree) -> bool:
    """A ray that leaves a closed shell meets the back of a face first."""
    _, normal, _, _ = tree.ray_cast(point, Vector((0.31, 0.17, 0.93)))
    return normal is not None and normal.dot(Vector((0.31, 0.17, 0.93))) > 0


def gap_between(one: Shell, other: Shell, limit: float) -> float:
    """The distance between two shells, or the limit when they are farther apart."""
    if any(one.low[axis] > other.high[axis] + limit or other.low[axis] > one.high[axis] + limit for axis in range(3)):
        return limit
    if one.tree.overlap(other.tree) or is_inside(one.points[0], other.tree) or is_inside(other.points[0], one.tree):
        return 0.0
    near = (b.tree.find_nearest(point, limit)[3] for a, b in ((one, other), (other, one)) for point in a.points)
    return min((distance for distance in near if distance is not None), default=limit)


def join_touching(shells: list[Shell]) -> list[list[Shell]]:
    """Groups the shells that hold on to each other, the largest group first."""
    rest, groups = list(range(len(shells))), []
    while rest:
        waiting, group = [rest.pop(0)], []
        while waiting:
            index = waiting.pop()
            group.append(index)
            found = [other for other in rest if gap_between(shells[index], shells[other], TOUCH) < TOUCH]
            waiting += found
            rest = [other for other in rest if other not in found]
        groups.append([shells[index] for index in group])
    return sorted(groups, key=lambda group: -max((shell.high - shell.low).length for shell in group))


def place_of(shell: Shell) -> str:
    return "(" + ", ".join(f"{(a + b) / 2:.1f}" for a, b in zip(shell.low, shell.high)) + ")"


def shared_center(one: list, other: list, normal: Vector) -> Vector | None:
    """The middle of the area that two faces in one plane share, or None when it is tiny."""
    points, middle = one, sum(other, Vector()) / len(other)
    for index, start in enumerate(other):
        inward = normal.cross(other[(index + 1) % len(other)] - start)
        if inward.dot(middle - start) < 0:
            inward.negate()
        kept = []
        for i, point in enumerate(points):
            following = points[(i + 1) % len(points)]
            a, b = inward.dot(point - start), inward.dot(following - start)
            if a >= 0:
                kept.append(point)
            if a * b < 0:
                kept.append(point.lerp(following, a / (a - b)))
        points = kept
        if len(points) < 3:
            return None
    area = sum(((points[i] - points[0]).cross(points[i + 1] - points[0]) for i in range(1, len(points) - 1)), Vector()).length / 2
    return sum(points, Vector()) / len(points) if area > 0.01 else None


def find_flicker(shells: list[Shell]) -> list[tuple[Shell, Shell, Vector]]:
    """Visible faces of two shells that share a plane and differ in color, without the side the model stands on."""
    floor = min((shell.low.z for shell in shells), default=0.0)
    planes = defaultdict(list)
    for shell in shells:
        for face, look in zip(shell.faces, shell.looks):
            points = [shell.points[index] for index in face]
            normal = sum(((points[i] - points[0]).cross(points[i + 1] - points[0]) for i in range(1, len(points) - 1)), Vector())
            if normal.length < 0.01:
                continue
            normal.normalize()
            depth = normal.dot(points[0])
            if normal.z > -0.99 or points[0].z > floor + SAME_PLANE:
                planes[tuple(round(axis, 1) for axis in normal), round(depth, 1)].append((shell, points, look, normal, depth))
    found = {}
    for group in planes.values():
        for i, (shell, points, look, normal, depth) in enumerate(group):
            for other, other_points, other_look, other_normal, other_depth in group[i + 1 :]:
                if shell is other or (id(shell), id(other)) in found or abs(depth - other_depth) > SAME_PLANE or normal.dot(other_normal) < 0.9999:
                    continue
                if max(abs(a - b) for a, b in zip(look, other_look)) < 0.03:
                    continue
                center = shared_center(points, other_points, normal)
                if center and not any(is_inside(center + normal * 0.01, cover.tree) for cover in shells if cover.solid):
                    found[id(shell), id(other)] = (shell, other, center)
    return list(found.values())


def read_object(source: bpy.types.Object) -> tuple[dict, list[Shell]]:
    """Returns the input of check_asset_spec for one mesh, with its modifiers applied, and its pieces."""
    evaluated = source.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    try:
        mesh.calc_loop_triangles()
        cage = source.name.endswith("_OuterCage")
        edges, corners = welded_edges(mesh)
        shells = [] if cage else split_shells(source, mesh, edges, corners)
        uvs = [value for entry in mesh.uv_layers.active.data for value in entry.uv] if mesh.uv_layers.active else []
        spec = {
            "triangles": len(mesh.loop_triangles),
            "scale": max(source.matrix_world.to_scale(), key=lambda axis: abs(axis - 1)),
            "materialCount": len({polygon.material_index for polygon in mesh.polygons}),
            "uvSetCount": len(mesh.uv_layers),
            "uvOverflow": round(max(0.0, -min(uvs), max(uvs) - 1), 3) if uvs else None,
            "bonesPerVertex": count_influences(source, mesh),
            "textureSize": max((max(image.size) for material in mesh.materials for image in images_of(material)), default=0) or None,
            "nonManifoldEdges": None if cage else sum(count % 2 for count in edges.values()),
            "insideOutShells": None if cage else sum(shell.turned for shell in shells),
        }
        return {field: value for field, value in spec.items() if value is not None}, shells
    finally:
        evaluated.to_mesh_clear()


def find_floating(shells: list[Shell]) -> list[tuple[list[Shell], float, str]]:
    """Groups that hold on to nothing, with the gap to the nearest piece. The ground and the largest piece hold the rest."""
    floor = min((shell.low.z for shell in shells), default=0.0)
    groups = join_touching(shells)
    held = [number == 0 or any(shell.low.z <= floor + TOUCH for shell in group) for number, group in enumerate(groups)]
    found = []
    for number, group in enumerate(groups):
        if held[number]:
            continue
        others = [shell for index, other in enumerate(groups) if index != number for shell in other]
        gap, near = min(((gap_between(one, other, NEAR), other.owner) for one in group for other in others), key=lambda pair: pair[0])
        torn = {shell.owner for shell in group} & {shell.owner for shell in others}
        if torn or gap < NEAR:
            found.append((group, gap, near if gap < NEAR else ""))
    return found


def describe(report: dict, shells: dict[str, list[Shell]]) -> list[str]:
    """Names each fault with its place, and adds the faults between pieces to the report."""
    lines = []
    every = [shell for own in shells.values() for shell in own]
    for name in shells:
        report[name] |= {"floatingShells": 0, "flickeringFaces": 0}
    for group, gap, near in find_floating(every):
        for shell in group:
            report[shell.owner]["floatingShells"] += 1
        names = " and ".join(dict.fromkeys(shell.owner for shell in group))
        where = f"ends {gap:.2f} studs before {near}" if near else "is far from every other piece"
        lines.append(f"FIX {names}: the piece at {place_of(group[0])} {where}, so it hangs in the air; close the gap")
    for name, own in shells.items():
        turned = [place_of(shell) for shell in own if shell.turned]
        if turned:
            lines.append(f"FIX {name}: faces turned inward on {len(turned)} pieces, such as at {turned[0]}; recalculate the normals outside, or Roblox does not draw them")
        if report[name].get("uvOverflow", 0) > 0.001:
            lines.append(f"FIX {name}: UVs leave the texture by {report[name]['uvOverflow']}; scale them into 0 to 1")
        if report[name].get("nonManifoldEdges", 0) > 0:
            lines.append(f"FIX {name}: {report[name]['nonManifoldEdges']} open edges; close the hole or delete the wall inside")
    bare = [name for name, spec in report.items() if spec["uvSetCount"] == 0]
    if bare:
        lines.append(f"LOOK {', '.join(bare)}: no UV map; fine with vertex colors, needed before any texture")
    for one, other, center in find_flicker(every):
        report[one.owner]["flickeringFaces"] += 1
        where = ", ".join(f"{axis:.1f}" for axis in center)
        lines.append(f"FIX {' and '.join(dict.fromkeys((one.owner, other.owner)))}: two faces of different color share a plane at ({where}) and flicker; move one by 0.02")
    return lines


def draw(picture: str, size: int = 480) -> None:
    """Draws the scene from four sides next to a figure of 5 studs. Adds a camera, so never save the file after it."""
    scene = bpy.context.scene
    meshes = [item for item in scene.objects if item.type == "MESH"]
    corners = [item.matrix_world @ Vector(corner) for item in meshes for corner in item.bound_box]
    low, high = (Vector(pick(corner[axis] for corner in corners) for axis in range(3)) for pick in (min, max))
    figure = bpy.data.meshes.new("Figure")
    figure.from_pydata([(x, y, z) for z in (0, 5) for x, y in ((0, 0), (2, 0), (2, 1), (0, 1))], [], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    body = bpy.data.objects.new("Figure", figure)
    body.location = (high.x + 1, (low.y + high.y) / 2 - 0.5, low.z)
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    for item in (body, camera):
        scene.collection.objects.link(item)
    scene.camera = camera
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    shading = scene.display.shading
    painted = any(item.data.color_attributes for item in meshes)
    textured = any(images_of(slot.material) for item in meshes for slot in item.material_slots)
    shading.light, shading.show_shadows, shading.show_cavity = "STUDIO", True, True
    scene.world = bpy.data.worlds.new("Background")
    scene.world.color, shading.background_type = (0.55, 0.6, 0.65), "WORLD"
    shading.color_type = "TEXTURE" if textured else "VERTEX" if painted else "MATERIAL"
    for material in bpy.data.materials:
        shader = shader_of(material)
        if shader:
            material.diffuse_color = shader.inputs["Base Color"].default_value
    middle, reach = (low + high) / 2, max((high - low).length, 2)
    camera.data.clip_end = reach * 10
    sheet = numpy.zeros((size * 2, size * 2, 4), dtype=numpy.float32)
    for number, (turn, height) in enumerate(((-90, 12), (-45, 28), (135, 28), (-60, 62))):
        turn, height = math.radians(turn), math.radians(height)
        away = Vector((math.cos(turn) * math.cos(height), math.sin(turn) * math.cos(height), math.sin(height)))
        camera.matrix_world = Matrix.Translation(middle + away * reach * 2) @ (-away).to_track_quat("-Z", "Y").to_matrix().to_4x4()
        scene.render.filepath = f"{picture}.{number}.png"
        bpy.ops.render.render(write_still=True)
        view = bpy.data.images.load(scene.render.filepath)
        pixels = numpy.empty(size * size * 4, dtype=numpy.float32)
        view.pixels.foreach_get(pixels)
        os.remove(scene.render.filepath)
        row, column = 1 - number // 2, number % 2
        sheet[row * size : (row + 1) * size, column * size : (column + 1) * size] = pixels.reshape(size, size, 4)
    image = bpy.data.images.new("Sheet", size * 2, size * 2)
    image.pixels.foreach_set(sheet.ravel())
    image.filepath_raw, image.file_format = picture, "PNG"
    image.save()


def describe_file(path: str, sides: list[float], materials: int) -> list[str]:
    """Names what is wrong with the file as a whole."""
    lines = []
    unit = fbx_unit(path) if path.lower().endswith(".fbx") else 100.0
    if abs(unit - 100) > 0.01:
        lines.append(f"FIX the file: it counts in units of {unit:g} cm, so it arrives {100 / unit:g} times too large in Studio; export with apply_scale_options FBX_SCALE_UNITS")
    if max(sides) < 0.2:
        lines.append(f"LOOK the file: the whole model is {max(sides):.3f} studs; scale it to the height it has in the game")
    if materials > 2:
        lines.append(f"LOOK the file: {materials} materials; pieces that share one texture and one material draw in one batch")
    return lines


def show(lines: list[str]) -> None:
    """Prints the lines, and only the first few of each kind for one mesh."""
    counts, shown = Counter(line.split(":")[0] for line in lines), Counter()
    for line in lines:
        key = line.split(":")[0]
        shown[key] += 1
        if shown[key] <= SHOWN:
            print(f"  {line}")
        elif shown[key] == SHOWN + 1:
            print(f"  {key}: and {counts[key] - SHOWN} more")
    print("  Repair every FIX, then run this again." if lines else "  No faults found in the shape.")


def main(source_path: str, report_path: str, picture: str = "") -> None:
    load_source(source_path)
    meshes = sorted((item for item in bpy.context.scene.objects if item.type == "MESH"), key=lambda item: item.name)
    found = {item.name: read_object(item) for item in meshes}
    if not found:
        raise ValueError(f"no mesh in {source_path}")
    report = {name: spec for name, (spec, _) in found.items()}
    shells = {name: own for name, (_, own) in found.items() if own}
    lines = describe(report, shells)
    with open(report_path, "w", encoding="utf-8") as output:
        json.dump(report, output, indent=2)
    points = [point for own in shells.values() for shell in own for point in (shell.low, shell.high)]
    sides = [max(point[axis] for point in points) - min(point[axis] for point in points) for axis in range(3)] if points else [0, 0, 0]
    size = " by ".join(f"{side:.1f}" for side in sides)
    materials = {slot.material.name for item in meshes for slot in item.material_slots if slot.material}
    print(f"MESH CHECK: {len(report)} meshes, {sum(spec['triangles'] for spec in report.values())} triangles, {len(materials)} materials, {size} studs")
    show(describe_file(source_path, sides, len(materials)) + lines)
    if picture:
        draw(os.path.abspath(picture))
        print(f"  Picture with a figure of 5 studs: {picture}")


if __name__ == "__main__":
    main(*sys.argv[sys.argv.index("--") + 1 :])
