"""
Scores one 3D result of an agent: facts that a picture cannot show. It shares no code with the
scripts that the skills ship, so that a mistake in one does not hide in the other.

Usage: blender --background --factory-startup --python score.py -- <task id> <result folder> <report.json>
"""

import json
import math
import os
import re
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass

import bpy
import numpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
TOUCH = 0.05
SAME_PLANE = 0.002
GIANT = 100
DEFAULT_NAME = re.compile(
    r"^(?:cube|cylinder|(?:uv|ico)?[ _]?sphere|plane|cone|torus|circle|grid|suzanne|mesh|object|text|(?:bezier|nurbs)\w*)(?:[._ ]?\d+)*$",
    re.IGNORECASE,
)


@dataclass
class Shell:
    """One connected surface of a mesh, in world space."""

    owner: str
    points: list
    faces: list
    low: Vector
    high: Vector
    tree: BVHTree


@dataclass
class Face:
    """One polygon in world space with the color a player sees on it."""

    points: list
    normal: Vector
    area: float
    color: tuple


class Result:
    """The imported file with everything the checks read, worked out once."""

    def __init__(self, folder: str, file: str):
        self.folder = folder
        self.path = os.path.join(folder, file)
        self.objects = self.load(1)
        self.oversize = 100 if any(max(item.dimensions) > GIANT for item in self.objects) else 1
        if self.oversize > 1:
            self.objects = self.load(self.oversize)
        self.points = {item.name: [item.matrix_world @ vertex.co for vertex in item.data.vertices] for item in self.objects}
        self.shells = [shell for item in self.objects for shell in split_shells(item, self.points[item.name])]
        self.faces = [face for item in self.objects for face in read_faces(item, self.points[item.name])]
        every = [point for points in self.points.values() for point in points]
        self.low, self.high = bounds(every) if every else (Vector(), Vector())

    def load(self, shrink: float) -> list:
        """Imports the file at the size it gets in Studio, divided by shrink."""
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.fbx(filepath=self.path, global_scale=100 / file_unit(self.path) / shrink)
        bpy.context.view_layer.update()
        return [item for item in bpy.context.scene.objects if item.type == "MESH" and item.data.polygons]

    def triangles(self, item) -> int:
        item.data.calc_loop_triangles()
        return len(item.data.loop_triangles)

    def named(self, pattern: str) -> list:
        return [item for item in self.objects if re.search(pattern, item.name, re.IGNORECASE)]

    def middle(self, item) -> Vector:
        return sum(bounds(self.points[item.name]), Vector()) / 2

    def size(self, item) -> Vector:
        low, high = bounds(self.points[item.name])
        return high - low


def file_unit(path: str) -> float:
    """Centimeters in one unit of the file. Blender converts by this number and Studio does not, so it is undone."""
    from io_scene_fbx import parse_fbx

    settings = next(block for block in parse_fbx.parse(path)[0].elems if block.id == b"GlobalSettings")
    values = {entry.props[0]: entry.props[-1] for group in settings.elems if group.id == b"Properties70" for entry in group.elems}
    return values.get(b"UnitScaleFactor", 1.0)


def pixels(image):
    """The picture as rows of pixels from the bottom up, each with its channels."""
    flat = numpy.empty(image.size[0] * image.size[1] * image.channels, dtype=numpy.float32)
    image.pixels.foreach_get(flat)
    return flat.reshape(image.size[1], image.size[0], image.channels)


def bounds(points) -> tuple:
    return tuple(Vector(pick(point[axis] for point in points) for axis in range(3)) for pick in (min, max))


def split_shells(item, points) -> list:
    parent = list(range(len(points)))

    def root(index):
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    for polygon in item.data.polygons:
        first = root(polygon.vertices[0])
        for index in polygon.vertices[1:]:
            parent[root(index)] = first
    groups = defaultdict(list)
    for polygon in item.data.polygons:
        groups[root(polygon.vertices[0])].append(tuple(polygon.vertices))
    shells = []
    for faces in groups.values():
        used = sorted({index for face in faces for index in face})
        place = {index: position for position, index in enumerate(used)}
        corners = [points[index] for index in used]
        sides = [tuple(place[index] for index in face) for face in faces]
        shells.append(Shell(item.name, corners, sides, *bounds(corners), BVHTree.FromPolygons(corners, sides)))
    return shells


def base_image(material):
    if not material or not material.node_tree:
        return None
    shader = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
    links = shader.inputs["Base Color"].links if shader else []
    return links[0].from_node.image if links and links[0].from_node.type == "TEX_IMAGE" else None


def read_faces(item, points) -> list:
    """Reads the color of a face from the texture, or else from the vertex colors, or else from the material."""
    layer, painted = item.data.uv_layers.active, item.data.color_attributes.active_color
    pictures = {}
    faces = []
    for polygon in item.data.polygons:
        material = item.material_slots[polygon.material_index].material if item.material_slots else None
        image = base_image(material)
        color = tuple(material.diffuse_color[:3]) if material else (0.8, 0.8, 0.8)
        if image and image.size[0] and layer:
            if image.name not in pictures:
                pictures[image.name] = pixels(image)
            picture = pictures[image.name]
            u, v = (sum(layer.data[loop].uv[axis] for loop in polygon.loop_indices) / len(polygon.loop_indices) for axis in (0, 1))
            color = tuple(picture[int(v % 1 * picture.shape[0]) % picture.shape[0], int(u % 1 * picture.shape[1]) % picture.shape[1], :3])
        elif painted:
            corners = polygon.loop_indices if painted.domain == "CORNER" else polygon.vertices
            color = tuple(sum(painted.data[corner].color_srgb[axis] for corner in corners) / len(corners) for axis in range(3))
        corners = [points[index] for index in polygon.vertices]
        normal = sum(((corners[i] - corners[0]).cross(corners[i + 1] - corners[0]) for i in range(1, len(corners) - 1)), Vector())
        if normal.length > 1e-9:
            faces.append(Face(corners, normal.normalized(), normal.length / 2, color))
    return faces


def within(point, tree) -> bool:
    """A point lies inside a closed surface when a ray from it leaves the surface an odd number of times."""
    crossings, ahead = 0, Vector((0.0123, 0.0234, 1)).normalized()
    while (hit := tree.ray_cast(point, ahead)[0]) is not None:
        crossings += 1
        point = hit + ahead * 1e-4
    return crossings % 2 == 1


def touching(one: Shell, other: Shell, gap: float = TOUCH) -> bool:
    if any(one.low[axis] > other.high[axis] + gap or other.low[axis] > one.high[axis] + gap for axis in range(3)):
        return False
    if one.tree.overlap(other.tree) or within(one.points[0], other.tree) or within(other.points[0], one.tree):
        return True
    return any(b.tree.find_nearest(point, gap)[0] is not None for a, b in ((one, other), (other, one)) for point in a.points)


def loose_shells(shells, scope: str) -> list:
    """Shells that hang on nothing. A model stands on the ground, an object hangs together on its own, and a vehicle does either, because its body floats between the wheels."""
    floor = min(shell.low.z for shell in shells)
    largest = max(shells, key=lambda shell: (shell.high - shell.low).length)
    waiting = [shell for shell in shells if (scope != "object" and shell.low.z <= floor + TOUCH) or (scope != "model" and shell is largest)]
    rest = [shell for shell in shells if not any(shell is start for start in waiting)]
    while waiting:
        shell = waiting.pop()
        found = [other for other in rest if touching(shell, other)]
        waiting += found
        rest = [other for other in rest if not any(other is hit for hit in found)]
    return rest


def shared_area(one, other, normal) -> float:
    """Area that two convex polygons in one plane have in common."""
    across = normal.orthogonal().normalized()
    up = normal.cross(across)
    outline, window = ([(point.dot(across), point.dot(up)) for point in points] for points in (one, other))
    for (ax, ay), (bx, by) in zip(window, window[1:] + window[:1]):
        side = [(bx - ax) * (y - ay) - (by - ay) * (x - ax) for x, y in outline]
        kept = []
        for i, (x, y) in enumerate(outline):
            px, py = outline[i - 1]
            if (side[i - 1] > 0) != (side[i] > 0):
                cut = side[i - 1] / (side[i - 1] - side[i])
                kept.append((px + cut * (x - px), py + cut * (y - py)))
            if side[i] > 0:
                kept.append((x, y))
        outline = kept
        if len(outline) < 3:
            return 0.0
    return abs(sum(outline[i - 1][0] * y - x * outline[i - 1][1] for i, (x, y) in enumerate(outline))) / 2


def in_sight(tree, point, normal) -> bool:
    across = normal.orthogonal().normalized()
    up = normal.cross(across)
    views = [normal] + [(normal + across * math.cos(turn) + up * math.sin(turn)).normalized() for turn in (i * math.pi / 4 for i in range(8))]
    return any(tree.ray_cast(point + normal * 0.01, view)[0] is None for view in views)


# Checks that hold for every mesh in a Roblox game. Each returns the problems it found.


def check_scale(result, _):
    """An FBX that counts in centimeters arrives 100 times too large, and an unapplied scale distorts the part."""
    if result.oversize > 1:
        return [f"the model arrives {result.oversize} times too large"]
    return [f"{item.name} has scale {tuple(round(axis, 3) for axis in item.matrix_world.to_scale())}" for item in result.objects if any(abs(axis - 1) > 0.001 for axis in item.matrix_world.to_scale())]


def check_material(result, _):
    used = {item.name: len({polygon.material_index for polygon in item.data.polygons}) for item in result.objects}
    return [f"{name} has {count} materials" for name, count in used.items() if count > 1]


def check_uvs(result, _):
    problems = []
    for item in result.objects:
        if len(item.data.uv_layers) != 1:
            problems.append(f"{item.name} has {len(item.data.uv_layers)} UV maps")
            continue
        spots = numpy.array([loop.uv for loop in item.data.uv_layers[0].data])
        if spots.min() < -0.001 or spots.max() > 1.001:
            problems.append(f"{item.name} has UVs from {spots.min():.2f} to {spots.max():.2f}")
    return problems


def check_closed(result, _):
    """A surface is closed when an even number of faces meets at every edge, also where two closed shells touch."""
    problems = []
    for item in result.objects:
        spots = [tuple(round(axis, 4) for axis in point) for point in result.points[item.name]]
        edges = Counter(frozenset((spots[a], spots[b])) for polygon in item.data.polygons for a, b in polygon.edge_keys)
        holes = sum(count == 1 and len(edge) == 2 for edge, count in edges.items())
        walls = sum(count % 2 == 1 and count > 1 for count in edges.values())
        if holes:
            problems.append(f"{item.name} has {holes} edges along holes")
        if walls:
            problems.append(f"{item.name} has {walls} edges along walls inside it")
    return problems


def check_outside(result, _):
    """Roblox hides the back of a face, so a closed shell that is inside out looks hollow."""
    problems = Counter()
    for shell in result.shells:
        edges = Counter(frozenset((face[i - 1], face[i])) for face in shell.faces for i in range(len(face)))
        volume = sum(shell.points[face[0]].dot(shell.points[face[i]].cross(shell.points[face[i + 1]])) for face in shell.faces for i in range(1, len(face) - 1))
        if all(count == 2 for count in edges.values()) and volume < -1e-6:
            problems[shell.owner] += 1
    return [f"{name} has {count} shells inside out" for name, count in problems.items()]


def check_names(result, _):
    return [f"{item.name} keeps a default name" for item in result.objects if DEFAULT_NAME.match(item.name)]


def check_flicker(result, _):
    """Two faces of different color in one plane fight over the same pixels. The same color never shows it, and nobody sees what the model stands on."""
    planes = defaultdict(list)
    floor = min((shell.low.z for shell in result.shells), default=0)
    for face in result.faces:
        if face.normal.z < -0.99 and face.points[0].z < floor + SAME_PLANE:
            continue
        depth = face.normal.dot(face.points[0])
        planes[tuple(round(axis, 1) for axis in face.normal), round(depth, 1)].append((depth, face))
    everything = BVHTree.FromPolygons([point for shell in result.shells for point in shell.points], offset_faces(result.shells))
    found = 0
    for group in planes.values():
        for i, (depth, face) in enumerate(group):
            for other_depth, other in group[i + 1 :]:
                if abs(depth - other_depth) > SAME_PLANE or face.normal.dot(other.normal) < 0.9999:
                    continue
                if max(abs(a - b) for a, b in zip(face.color, other.color)) < 0.02 or shared_area(face.points, other.points, face.normal) < 0.01:
                    continue
                small = min(face, other, key=lambda side: side.area)
                found += in_sight(everything, sum(small.points, Vector()) / len(small.points), face.normal)
    return [f"{found} pairs of faces flicker"] if found else []


def offset_faces(shells) -> list:
    faces, start = [], 0
    for shell in shells:
        faces += [tuple(start + index for index in face) for face in shell.faces]
        start += len(shell.points)
    return faces


def check_images(result, _):
    lost = {image.name for item in result.objects for slot in item.material_slots if (image := base_image(slot.material)) and not image.size[0]}
    return [f"the texture {name} is not in the file" for name in sorted(lost)]


# Checks that a task asks for, with their value from tasks.json.


def check_triangles(result, limit):
    count = sum(result.triangles(item) for item in result.objects)
    return [f"{count} triangles, above {limit}"] if count > limit else []


def check_connected(result, scope):
    groups = [[shell for shell in result.shells if shell.owner == item.name] for item in result.objects] if scope == "object" else [result.shells]
    return [f"{shell.owner} has a part in the air at {tuple(round(axis, 1) for axis in (shell.low + shell.high) / 2)}" for group in groups for shell in loose_shells(group, scope)]


def off_center(low, high, origin) -> list:
    size = high - low
    problems = [f"{abs(origin[axis] - (low[axis] + high[axis]) / 2):.2f} studs off center" for axis in (0, 1) if abs(origin[axis] - (low[axis] + high[axis]) / 2) > max(0.1 * size[axis], 0.1)]
    return problems + ([f"{origin.z - low.z:.2f} studs above the bottom"] if abs(origin.z - low.z) > 0.1 else [])


def check_pivot(result, _):
    """Studio puts the pivot of an imported model at the origin of the file."""
    return [f"the pivot is {problem}" for problem in off_center(result.low, result.high, Vector())]


def check_height(result, limits):
    height = result.high.z - result.low.z
    return [] if limits[0] <= height <= limits[1] else [f"{height:.1f} studs tall"]


def check_size(result, expected):
    size, slack = expected
    return [f"{extent:.2f} studs along {axis}" for axis, extent in zip("xyz", result.high - result.low) if abs(extent - size) > slack]


def check_pieces(result, patterns):
    return [f"no part is named {pattern.split('|')[0]}" for pattern in patterns if not result.named(pattern)]


def check_walls(result, size):
    """Walls meet when each is exactly as wide as the grid and keeps its pivot in the same corner."""
    problems, offsets = [], {}
    for item in result.named("wall|window|door"):
        if re.search("corner|post|pillar|column|rail|stair|roof|floor", item.name, re.IGNORECASE):
            continue
        low, high = bounds(result.points[item.name])
        extent = high - low
        along = 0 if extent.x >= extent.y else 1
        if abs(extent[along] - size[0]) > 0.02 or abs(extent.z - size[1]) > 0.02:
            problems.append(f"{item.name} is {extent[along]:.2f} by {extent.z:.2f} studs")
        offsets[item.name] = (round(item.matrix_world.translation[along] - low[along], 2), round(item.matrix_world.translation.z - low.z, 2))
    return problems + ([f"the pivots differ: {offsets}"] if len(set(offsets.values())) > 1 else [])


def check_spans(result, sizes):
    """Pieces that have to fill their place on the grid. A single width may run along either side."""
    problems = []
    for pattern, (across, deep, tall) in sizes.items():
        for item in result.named(pattern)[:1]:
            extent = result.size(item)
            widths = [extent.x, extent.y] if deep else [max(extent.x, extent.y)]
            wanted = [across, deep] if deep else [across]
            wrong = [found for found, size in zip([*widths, extent.z], [*wanted, tall]) if size and abs(found - size) > 0.05]
            if wrong:
                problems.append(f"{item.name} measures {' by '.join(f'{axis:.2f}' for axis in extent)} studs")
    return problems


def check_doorway(result, room):
    problems = []
    for item in result.named("door")[:1]:
        low, high = bounds(result.points[item.name])
        along, through = (0, 1) if high.x - low.x >= high.y - low.y else (1, 0)
        tree = BVHTree.FromPolygons(result.points[item.name], [tuple(polygon.vertices) for polygon in item.data.polygons])
        view = Vector((0, 0, 0))
        view[through] = 1
        free = []
        for column in range(int((high[along] - low[along]) / 0.25)):
            start = Vector((0, 0, 0))
            start[along], start[through] = low[along] + (column + 0.5) * 0.25, low[through] - 1
            heights = [0.5 + step * 0.25 for step in range(int((room[1] - 0.5) / 0.25) + 1)]
            free.append(all(tree.ray_cast(start + Vector((0, 0, low.z + height)), view)[0] is None for height in heights))
        widest = max((len(run) for run in "".join("x" if spot else " " for spot in free).split()), default=0) * 0.25
        if widest < room[0]:
            problems.append(f"the doorway is {widest:.1f} studs wide at {room[1]} studs of height")
    return problems


def check_shared_material(result, _):
    used = {(image.name if (image := base_image(slot.material)) else slot.material.name) for item in result.objects for slot in item.material_slots if slot.material}
    return [f"{len(used)} materials where one texture could serve all"] if len(used) != 1 else []


def check_parts(result, counts):
    found = {pattern: len(result.named(pattern)) for pattern in counts}
    return [f"{found[pattern]} separate parts for the {pattern.split('|')[0]} instead of {count}" for pattern, count in counts.items() if found[pattern] != count]


def check_joints(result, places):
    """A part turns around its own pivot: a leg at its top, and a wing, tail, or jaw at the end near the body."""
    body = result.named("body|torso")
    if not body:
        return ["no body to join"]
    center = result.middle(body[0])
    problems = []
    for pattern, place in places.items():
        for item in result.named(pattern):
            middle, size, pivot = result.middle(item), result.size(item), item.matrix_world.translation
            if any(abs(pivot[axis] - middle[axis]) > size[axis] * 0.65 + 0.05 for axis in range(3)):
                problems.append(f"{item.name} turns around a point outside it")
            elif place == "top" and pivot.z < middle.z:
                problems.append(f"{item.name} turns at its lower end")
            elif place == "near" and (pivot - center).length >= (middle - center).length:
                problems.append(f"{item.name} turns at its far end")
    return problems


def check_mirrored(result, pattern):
    """Every part beside the middle needs a twin of the same size on the other side."""
    parts = {item: (result.middle(item), result.size(item)) for item in result.named(pattern)}
    if not parts:
        return ["no parts to compare"]
    body = result.named("body|torso|chassis|cab")
    center = result.middle(body[0]).x if body else (result.low.x + result.high.x) / 2
    alone = []
    for item, (middle, size) in parts.items():
        twin = Vector((2 * center - middle.x, middle.y, middle.z))
        if not any(other is not item and max(map(abs, place - twin)) < 0.05 and max(map(abs, extent - size)) < 0.05 for other, (place, extent) in parts.items()):
            alone.append(f"{item.name} has no mirrored twin")
    return alone


def buried(points, shells) -> set:
    """Indices of the points that lie deeper than TOUCH inside one of the shells."""
    found = set()
    for shell in shells:
        for index, point in enumerate(points):
            if index not in found and all(shell.low[axis] < point[axis] < shell.high[axis] for axis in range(3)) and within(point, shell.tree):
                if shell.tree.find_nearest(point)[3] > TOUCH:
                    found.add(index)
    return found


def turned(points, pivot, axis, degrees) -> list:
    turn = Matrix.Rotation(math.radians(degrees), 3, axis)
    return [pivot + turn @ (point - pivot) for point in points]


def check_swing(result, spec):
    """Turns a part around its own pivot. Corners that were outside the rest of the model have to stay outside."""
    for item in result.named(spec["part"])[:1]:
        rest = [shell for shell in result.shells if shell.owner != item.name]
        points, pivot, size = result.points[item.name], item.matrix_world.translation, result.size(item)
        axis = {"x": "X", "thin": "X" if size.x < size.y else "Y"}[spec["axis"]]
        before = buried(points, rest)
        ways = [max(len(buried(turned(points, pivot, axis, way * degrees), rest) - before) for degrees in spec["degrees"]) for way in (1, -1)]
        if min(ways) > 0.03 * len(points):
            return [f"{min(ways)} of {len(points)} corners of {item.name} run into the rest when it turns"]
    return []


def check_hinge(result, pattern):
    """The lid of a chest turns around the lower edge at its back, which is +Y because the front looks along -Y."""
    for item in result.named(pattern)[:1]:
        points, pivot = result.points[item.name], item.matrix_world.translation
        low, high = bounds(points)
        edge = min(point.z for point in points if point.y > high.y - 0.25 * (high.y - low.y))
        if abs(pivot.y - high.y) > 0.3 or abs(pivot.z - edge) > 0.35:
            return [f"the pivot of {item.name} is {high.y - pivot.y:.1f} studs in front of its back edge and {pivot.z - edge:.1f} above its lower edge"]
    return []


def check_hollow(result, pattern):
    """Looks down into the open box: most of it has to be lower than the rim, and not empty down to the floor."""
    lid = result.named(pattern)[:1]
    rest = [shell for shell in result.shells if not lid or shell.owner != lid[0].name]
    if not lid or not rest:
        return ["no box under the lid"]
    rim = bounds(result.points[lid[0].name])[0].z
    low = Vector(min(shell.low[axis] for shell in rest) for axis in range(3))
    high = Vector(max(shell.high[axis] for shell in rest) for axis in range(3))
    tree = BVHTree.FromPolygons([point for shell in rest for point in shell.points], offset_faces(rest))
    spots = [Vector((low.x + (high.x - low.x) * (0.2 + 0.06 * x), low.y + (high.y - low.y) * (0.25 + 0.05 * y), rim + 1)) for x in range(11) for y in range(11)]
    depths = sorted((rim - hit.z) / (rim - low.z) for spot in spots if (hit := tree.ray_cast(spot, Vector((0, 0, -1)))[0]))
    if not depths or depths[len(depths) // 3] < 0.15:
        return ["the box is closed or full to the rim"]
    return ["the box is empty"] if depths[len(depths) // 2] > 0.85 else []


def check_wheels(result, pattern):
    """A wheel turns around its middle, stands on the ground, and neither cuts into the body nor does so when it steers."""
    problems = []
    wheels = result.named(pattern)
    names = {wheel.name for wheel in wheels}
    rest = [shell for shell in result.shells if shell.owner not in names]
    for wheel in wheels:
        middle, size, pivot = result.middle(wheel), result.size(wheel), wheel.matrix_world.translation
        if (pivot - middle).length > 0.1:
            problems.append(f"{wheel.name} turns {(pivot - middle).length:.1f} studs beside its middle")
        if abs(size.y - size.z) > 0.03 * size.z or size.x > size.z:
            problems.append(f"{wheel.name} is not round along the direction of travel")
        if middle.z - size.z / 2 > result.low.z + TOUCH:
            problems.append(f"{wheel.name} hangs above the ground")
        rim = [point for point in result.points[wheel.name] if Vector((0, point.y - middle.y, point.z - middle.z)).length > size.z * 0.3]
        if len(buried(rim, rest)) > 0.01 * len(rim):
            problems.append(f"{wheel.name} cuts into the body")
    pairs = [sorted(wheels, key=lambda wheel: result.middle(wheel).y)[:2], sorted(wheels, key=lambda wheel: result.middle(wheel).y)[-2:]]
    blocked = [[wheel.name for wheel in pair for way in (25, -25) if len(buried(turned(result.points[wheel.name], wheel.matrix_world.translation, "Z", way), rest)) > 0.03 * len(result.points[wheel.name])] for pair in pairs]
    return problems + ([f"{blocked[0][0]} hits the body when it steers"] if wheels and all(blocked) else [])


def check_hub(result, pattern):
    for item in result.named(pattern)[:1]:
        away = item.matrix_world.translation - result.middle(item)
        size = result.size(item)
        thin = 0 if size.x < size.y else 1
        off = max(abs(away[axis]) for axis in range(3) if axis != thin)
        if off > 0.03 * size.z:
            return [f"{item.name} turns {off:.1f} studs beside its middle"]
    return []


def check_faces_front(result, pattern):
    """The front view of Blender looks along +Y, and Studio shows that side as the front."""
    ahead = [result.middle(item).y for item in result.named(pattern)]
    if not ahead:
        return [f"no {pattern.split('|')[0]} that shows the front"]
    return [] if sum(ahead) / len(ahead) < (result.low.y + result.high.y) / 2 else ["the model faces backwards"]


def load_map(result, name):
    path = os.path.join(result.folder, f"crate_{name}.png")
    if not os.path.exists(path):
        return None
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = "Non-Color"
    return pixels(image)[:, :, :3]


def check_maps(result, names):
    problems = []
    for name in names:
        picture = load_map(result, name)
        if picture is None:
            problems.append(f"no {name} map")
            continue
        if picture.shape[:2] != (1024, 1024):
            problems.append(f"the {name} map is {picture.shape[1]} by {picture.shape[0]}")
        if name == "normal":
            length = numpy.linalg.norm(picture * 2 - 1, axis=2)
            if picture[:, :, 2].mean() < 0.7 or (abs(length - 1) < 0.15).mean() < 0.9:
                problems.append("the normal map is not a tangent-space map")
            elif picture[:, :, :2].std() < 0.01:
                problems.append("the normal map is flat")
        elif name == "metalness" and ((picture[:, :, 0] > 0.1) & (picture[:, :, 0] < 0.9)).mean() > 0.3:
            problems.append("the metalness map is mostly between wood and iron")
        elif name in ("color", "roughness") and picture.std() < 0.01:
            problems.append(f"the {name} map is one flat color")
    return problems


def check_unique_uvs(result, share):
    """Baked detail needs its own place in the map, so the area that two triangles share must be small."""
    grid = numpy.zeros((512, 512), dtype=numpy.int32)
    for item in result.objects:
        if not item.data.uv_layers:
            return [f"{item.name} has no UVs"]
        item.data.calc_loop_triangles()
        layer = item.data.uv_layers[0].data
        for triangle in item.data.loop_triangles:
            a, b, c = (numpy.array(layer[loop].uv) * 512 for loop in triangle.loops)
            low, high = numpy.floor(numpy.minimum(numpy.minimum(a, b), c)).astype(int), numpy.ceil(numpy.maximum(numpy.maximum(a, b), c)).astype(int)
            low, high = numpy.clip(low, 0, 511), numpy.clip(high, 1, 512)
            area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(area) < 1e-6:
                continue
            x, y = numpy.meshgrid(numpy.arange(low[0], high[0]) + 0.5, numpy.arange(low[1], high[1]) + 0.5)
            s = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area
            t = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area
            grid[low[1] : high[1], low[0] : high[0]] += (s > 0) & (t > 0) & (s + t < 1)
    covered, doubled = (grid > 0).sum(), (grid > 1).sum()
    return [f"{doubled / covered:.0%} of the used texture belongs to two places"] if covered and doubled / covered > share else []


def check_count(result, count):
    return [] if len(result.objects) == count else [f"{len(result.objects)} models instead of {count}"]


def check_colored(result, _):
    """A model of one plain grey has lost its colors on the way, whichever way it carries them."""
    shades = {tuple(round(channel, 1) for channel in face.color) for face in result.faces}
    return [] if len(shades) > 1 or max(shade := shades.pop()) - min(shade) > 0.05 else ["the whole model is grey"]


def check_textured(result, _):
    bare = [item.name for item in result.objects if not any((image := base_image(slot.material)) and image.size[0] for slot in item.material_slots)]
    return [f"{name} lost its texture" for name in bare]


def check_resembles(result, share):
    """Compares the surface with the original after both are scaled to the same height."""
    points = [point.copy() for points in result.points.values() for point in points]
    bpy.ops.import_scene.gltf(filepath=os.path.join(result.folder, "statue_raw.glb"))
    bpy.context.view_layer.update()
    raw = [item for item in bpy.context.selected_objects if item.type == "MESH"]
    original, faces = [], []
    for item in raw:
        faces += [tuple(len(original) + index for index in polygon.vertices) for polygon in item.data.polygons]
        original += [item.matrix_world @ vertex.co for vertex in item.data.vertices]
    fitted = []
    for cloud in (points, original):
        low, high = bounds(cloud)
        middle = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
        fitted.append([(point - middle) / (high.z - low.z) for point in cloud])
    tree = BVHTree.FromPolygons(fitted[1], faces)
    away = sorted(tree.find_nearest(point)[3] for point in fitted[0])
    typical = away[int(len(away) * 0.9)]
    return [f"the surface is {typical:.0%} of the height away from the original"] if typical > share else []


EVERY_MESH = {
    "scale": check_scale,
    "one material per mesh": check_material,
    "uvs": check_uvs,
    "closed": check_closed,
    "faces outside": check_outside,
    "names": check_names,
    "flicker": check_flicker,
    "textures inside": check_images,
    "colored": check_colored,
}
BY_TASK = {
    "triangles": check_triangles,
    "connected": check_connected,
    "pivot": check_pivot,
    "height": check_height,
    "size": check_size,
    "pieces": check_pieces,
    "parts": check_parts,
    "count": check_count,
    "walls": check_walls,
    "spans": check_spans,
    "doorway": check_doorway,
    "shared material": check_shared_material,
    "joints": check_joints,
    "mirrored": check_mirrored,
    "faces front": check_faces_front,
    "swing": check_swing,
    "hinge": check_hinge,
    "hollow": check_hollow,
    "wheels": check_wheels,
    "hub": check_hub,
    "maps": check_maps,
    "unique uvs": check_unique_uvs,
    "textured": check_textured,
    "resembles": check_resembles,
}


def score(task: dict, folder: str) -> dict:
    """Returns the problems for each check of a task. Without a usable file, every check fails."""
    checks = [(name, check, None) for name, check in EVERY_MESH.items()] + [(name, BY_TASK[name], value) for name, value in task["checks"].items()]
    path = os.path.join(folder, task["file"])
    if not os.path.exists(path):
        return {name: [f"{task['file']} is missing"] for name, _, _ in checks}
    result = Result(folder, task["file"])
    if not result.objects:
        return {name: [f"{task['file']} holds no mesh"] for name, _, _ in checks}
    return {name: check(result, value) for name, check, value in checks}


def find_task(task_id: str) -> dict:
    with open(os.path.join(HERE, "tasks.json"), encoding="utf-8") as source:
        return next(entry for entry in json.load(source) if entry["id"] == task_id)


def main(task_id: str, folder: str, report: str) -> None:
    problems = score(find_task(task_id), folder)
    with open(report, "w", encoding="utf-8") as output:
        json.dump(problems, output, indent=2)


if __name__ == "__main__":
    main(*sys.argv[sys.argv.index("--") + 1 :])
