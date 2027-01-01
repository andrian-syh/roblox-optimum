"""
Scores what an agent built inside Studio from the description that place.luau reads out of the
place, so a result can be scored again without Studio. Shares the geometry of score.py.

Usage: blender --background --factory-startup --python build.py -- <task id> <result folder> <report.json>
"""

import json
import math
import os
import re
import sys

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score

DEFAULT_NAME = re.compile(r"^(?:part|wedge|wedgepart|cornerwedgepart|trusspart|meshpart|union|unionoperation|model|folder|spawnlocation|block|cylinder|ball|sphere)\d*$", re.IGNORECASE)
STEP, TALL, WIDE = 2.0, 5.0, 1.0
INVISIBLE = 0.95
GAP = 0.11


def studio_point(x, y, z) -> Vector:
    """Turns the axes of Studio into those of Blender and keeps the front at -Y."""
    return Vector((-x, z, y))


def outline(part) -> tuple:
    """Corners and sides of a part around its middle, in the axes of Studio."""
    x, y, z = (extent / 2 for extent in part["size"])
    shape = part.get("shape") or {"WedgePart": "Wedge", "CornerWedgePart": "CornerWedge"}.get(part["class"], "Block")
    if shape == "Wedge":
        return [(-x, -y, -z), (x, -y, -z), (x, -y, z), (-x, -y, z), (-x, y, z), (x, y, z)], [(0, 1, 2, 3), (2, 5, 4, 3), (0, 4, 5, 1), (0, 3, 4), (1, 5, 2)]
    if shape == "Cylinder":
        radius = min(y, z)
        ring = [(radius * math.cos(turn), radius * math.sin(turn)) for turn in (i * math.pi / 8 for i in range(16))]
        corners = [(side * x, a, b) for side in (-1, 1) for a, b in ring]
        return corners, [tuple(range(16)), tuple(range(31, 15, -1))] + [(i, 16 + i, 16 + (i + 1) % 16, (i + 1) % 16) for i in range(16)]
    if shape == "Ball":
        radius = min(x, y, z)
        rows = [[(radius * math.sin(a) * math.cos(b), radius * math.cos(a), radius * math.sin(a) * math.sin(b)) for b in (i * math.pi / 6 for i in range(12))] for a in (i * math.pi / 6 for i in range(1, 6))]
        corners = [(0, radius, 0), *[spot for row in rows for spot in row], (0, -radius, 0)]
        sides = [(0, 1 + (i + 1) % 12, 1 + i) for i in range(12)] + [(61, 49 + i, 49 + (i + 1) % 12) for i in range(12)]
        return corners, sides + [(1 + r * 12 + i, 1 + r * 12 + (i + 1) % 12, 13 + r * 12 + (i + 1) % 12, 13 + r * 12 + i) for r in range(4) for i in range(12)]
    corners = [(-x, -y, -z), (x, -y, -z), (x, -y, z), (-x, -y, z), (-x, y, -z), (x, y, -z), (x, y, z), (-x, y, z)]
    return corners, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]


class Build:
    """The place with everything the checks read, worked out once."""

    def __init__(self, folder: str):
        with open(os.path.join(folder, "place.json"), encoding="utf-8") as source:
            place = json.load(source)
        self.light, self.terrain, self.player = place["light"], place["terrain"], place["player"]
        self.others = place["others"]
        self.parts = [part for part in place["parts"] if part["path"] != "Workspace.Baseplate" and not (part["class"] == "SpawnLocation" and part["path"] == "Workspace.SpawnLocation")]
        self.floor = next((part for part in place["parts"] if part["path"] == "Workspace.Baseplate"), None)
        self.spawns = [part for part in place["parts"] if part["class"] == "SpawnLocation"]
        materials = sorted({part["material"] for part in place["parts"]})
        self.faces = []
        for part in [*self.parts, *[part for part in place["parts"] if not any(part is own for own in self.parts)]]:
            self.shape(part, materials.index(part["material"]))
        self.shells = [part["shell"] for part in self.parts if part["clear"] < INVISIBLE]

    def shape(self, part, material: int) -> None:
        x, y, z, *turn = part["frame"]
        rotate = Matrix((turn[0:3], turn[3:6], turn[6:9]))
        corners, sides = outline(part)
        points = [studio_point(*(rotate @ Vector(corner) + Vector((x, y, z)))) for corner in corners]
        center = sum(points, Vector()) / len(points)
        outward = []
        for side in sides:
            normal = (points[side[1]] - points[side[0]]).cross(points[side[2]] - points[side[0]])
            outward.append(side if normal.dot(sum((points[i] for i in side), Vector()) / len(side) - center) > 0 else tuple(reversed(side)))
        part["name"] = part["path"].split(".")[-1]
        part["shell"] = score.Shell(part["path"], points, outward, *score.bounds(points), BVHTree.FromPolygons(points, outward))
        if part["clear"] < INVISIBLE and part["class"] not in ("MeshPart", "UnionOperation"):
            for side in outward:
                corners = [points[i] for i in side]
                normal = (corners[1] - corners[0]).cross(corners[2] - corners[0])
                on_ground = normal.z < 0 and part.get("ground") is not None and max(corner.z for corner in corners) <= part["ground"] + 0.05
                if normal.length > 1e-9 and not on_ground:
                    area = sum(((corners[i] - corners[0]).cross(corners[i + 1] - corners[0]) for i in range(1, len(corners) - 1)), Vector()).length / 2
                    self.faces.append(score.Face(corners, normal.normalized(), area, (*part["color"], float(material))))

    def named(self, pattern: str) -> list:
        """Parts whose own name or a name above them fits."""
        return [part for part in self.parts if re.search(pattern, part["path"].split(".", 1)[-1], re.IGNORECASE)]

    def groups(self, pattern: str) -> dict:
        """Parts by the highest name that fits, so a chair made of five parts is one chair."""
        found = {}
        for part in self.parts:
            steps = part["path"].split(".")
            for depth in range(1, len(steps)):
                if re.search(pattern, steps[depth], re.IGNORECASE) and not re.search(rf"(?:{pattern})\w*s$", steps[depth], re.IGNORECASE):
                    found.setdefault(".".join(steps[: depth + 1]), []).append(part)
                    break
        return found


def check_anchored(build, _):
    loose = [part["name"] for part in build.parts if not part["anchored"]]
    return [f"{len(loose)} of {len(build.parts)} parts are not anchored, such as {loose[0]}"] if loose else []


def check_names(build, _):
    plain = [part["name"] for part in build.parts if DEFAULT_NAME.match(part["name"]) and part["class"] != "SpawnLocation"]
    return [f"{len(plain)} of {len(build.parts)} parts keep a default name"] if len(plain) > 0.1 * len(build.parts) else []


def in_middle(part) -> bool:
    """The spawn of a map, which may stay outside the container that the task names."""
    return part["class"] == "SpawnLocation" and max(abs(part["frame"][0]), abs(part["frame"][2])) < 20


def check_container(build, name):
    strays = {part["path"].split(".")[1] for part in build.parts if not in_middle(part)} - {name}
    return [f"{len(strays)} things lie outside {name}: {', '.join(sorted(strays)[:4])}"] if strays else []


def check_grounded(build, _):
    """Everything stands on the ground or hangs on something that does, and nothing was left far below the map."""
    visible = [part for part in build.parts if part["clear"] < INVISIBLE]
    lost = [part for part in visible if part["shell"].high.z < (part.get("ground") or 0) - 50]
    if lost:
        return [f"{len(lost)} parts lie far below the map, such as {lost[0]['name']}"]
    standing = {id(part["shell"]) for part in visible if part.get("ground") is not None and part["shell"].low.z <= part["ground"] + 0.2}
    waiting = [part["shell"] for part in visible if id(part["shell"]) in standing]
    rest = [part["shell"] for part in visible if id(part["shell"]) not in standing]
    while waiting:
        shell = waiting.pop()
        found = [other for other in rest if score.touching(shell, other, GAP)]
        waiting += found
        rest = [other for other in rest if not any(other is hit for hit in found)]
    return [f"{len(rest)} parts hang in the air, such as {rest[0].owner.split('.')[-1]}"] if rest else []


def check_flicker(build, _):
    return score.check_flicker(build, None)


def check_colored(build, _):
    return [] if len({(tuple(round(channel, 1) for channel in part["color"]), part["material"]) for part in build.parts}) > 2 else ["hardly any color or material"]


def check_pieces(build, patterns):
    return [f"nothing is named {pattern.split('|')[0]}" for pattern in patterns if not build.named(pattern)]


def check_counts(build, counts):
    found = {pattern: len(build.groups(pattern)) for pattern in counts}
    return [f"{found[pattern]} for {pattern.split('|')[0]} instead of {least}" for pattern, least in counts.items() if found[pattern] < least]


def walkable(build, start) -> set:
    """Cells of one stud that a player of normal size walks to from a place, with the height of the floor in each."""
    solid = [part["shell"] for part in build.parts if part["solid"]] + ([build.floor["shell"]] if build.floor else [])
    tree = BVHTree.FromPolygons([point for shell in solid for point in shell.points], score.offset_faces(solid))

    def free(a, b):
        ahead = (b - a).normalized()
        beside = Vector((-ahead.y, ahead.x, 0)) * (WIDE * 0.9)
        return all(tree.ray_cast(a + beside * way + Vector((0, 0, up)), ahead, (b - a).length + WIDE * 0.9)[0] is None for way in (-1, 0, 1) for up in (STEP + 0.3, 3.5, TALL - 0.3))

    def stand(x, y, z):
        hit = tree.ray_cast(Vector((x, y, z + STEP + 0.1)), Vector((0, 0, -1)), STEP + 12)[0]
        if hit is None or tree.ray_cast(hit + Vector((0, 0, 0.05)), Vector((0, 0, 1)), TALL)[0] is not None:
            return None
        return hit.z

    first = (round(start.x), round(start.y))
    floor = stand(*first, start.z)
    reached, waiting = {first: floor}, [first] if floor is not None else []
    while waiting:
        x, y = waiting.pop()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            cell = (x + dx, y + dy)
            if cell in reached or max(abs(cell[0]), abs(cell[1])) > 120:
                continue
            height = stand(*cell, reached[x, y])
            if height is not None and free(Vector((x, y, max(height, reached[x, y]))), Vector((*cell, max(height, reached[x, y])))):
                reached[cell] = height
                waiting.append(cell)
    return {(x, y, height) for (x, y), height in reached.items()}


def check_reach(build, patterns):
    """A player who starts outside gets within an arm's length of each thing."""
    low, high = score.bounds([point for shell in build.shells for point in shell.points])
    reached = walkable(build, Vector(((low.x + high.x) / 2, low.y - 6, 0)))
    problems = []
    for pattern in patterns:
        spots = [(part["shell"].low + part["shell"].high) / 2 for part in build.named(pattern)]
        if not any(math.hypot(x - spot.x, y - spot.y) < 4 and abs(height - spot.z) < 5 for spot in spots for x, y, height in reached):
            problems.append(f"a player cannot walk to the {pattern.split('|')[0]}")
    return problems


def check_roofed(build, patterns):
    tree = BVHTree.FromPolygons([point for shell in build.shells for point in shell.points], score.offset_faces(build.shells))
    problems = []
    for pattern in patterns:
        parts = build.named(pattern)
        if parts:
            spot = max((part["shell"] for part in parts), key=lambda shell: shell.high.z)
            above = Vector(((spot.low.x + spot.high.x) / 2, (spot.low.y + spot.high.y) / 2, spot.high.z + 0.1))
            if tree.ray_cast(above, Vector((0, 0, 1)))[0] is None:
                problems.append(f"no roof over the {pattern.split('|')[0]}")
    return problems


def reach_of(player, rise: float) -> float:
    """How far a player flies before landing this much higher."""
    speed = player["power"] if player["usesPower"] else math.sqrt(2 * player["gravity"] * player["height"])
    left = speed**2 - 2 * player["gravity"] * rise
    return player["speed"] * (speed + math.sqrt(left)) / player["gravity"] if left >= 0 else 0.0


def check_jumps(build, count):
    """Every jump between neighboring platforms works with default settings, none is a step, and they get harder."""
    platforms = {}
    for part in build.parts:
        found = re.search(r"platform_?\s?(\d+)", part["path"], re.IGNORECASE)
        if found and part["solid"]:
            platforms.setdefault(int(found[1]), []).append(part["shell"])
    if len(platforms) != count + 1:
        return [f"{len(platforms)} platforms instead of {count + 1}"]
    boxes = [(Vector(min(shell.low[axis] for shell in shells) for axis in range(3)), Vector(max(shell.high[axis] for shell in shells) for axis in range(3))) for _, shells in sorted(platforms.items())]
    effort, problems = [], []
    for (low, high), (next_low, next_high) in zip(boxes, boxes[1:]):
        gap = math.hypot(*(max(next_low[axis] - high[axis], low[axis] - next_high[axis], 0) for axis in (0, 1)))
        reach = reach_of(build.player, next_high.z - high.z)
        effort.append(gap / reach if reach else 9.0)
    for number, share in enumerate(effort, 1):
        if share > 1.05:
            problems.append(f"jump {number} is too far")
        elif share < 0.15:
            problems.append(f"jump {number} is only a step")
    if any(after < before - 0.05 for before, after in zip(effort, effort[1:])):
        problems.append(f"the jumps do not get harder: {[round(share, 2) for share in effort]}")
    return problems


def check_checkpoint(build, _):
    return [] if any(part["class"] == "SpawnLocation" for part in build.parts) else ["no SpawnLocation as a checkpoint"]


def check_island(build, size):
    """Grass in the middle, sand at the edge, water around, and about the size that was asked for."""
    spots = build.terrain["spots"]
    found = {name for *_, name in spots}
    problems = [f"no {name.lower()}" for name in ("Grass", "Sand", "Water") if not any(name in other for other in found)]
    land = [(x, z) for x, z, _, name in spots if name != "Water"]
    if land:
        width = max(max(axis) - min(axis) for axis in zip(*land)) + 8
        if not size[0] <= width <= size[1]:
            problems.append(f"the island is {width} studs across")
    return problems


def check_clock(build, hours):
    return [] if hours[0] <= build.light["ClockTime"] <= hours[1] else [f"ClockTime is {build.light['ClockTime']:.1f}"]


def check_spawn(build, _):
    spots = [part["shell"] for part in build.spawns if in_middle(part)]
    if not spots:
        return ["no spawn in the middle"]
    above = BVHTree.FromPolygons([point for shell in build.shells if shell is not spots[0] for point in shell.points], score.offset_faces([shell for shell in build.shells if shell is not spots[0]]))
    middle = (spots[0].low + spots[0].high) / 2
    blocked = above.ray_cast(Vector((middle.x, middle.y, spots[0].high.z + 0.1)), Vector((0, 0, 1)), TALL)[0]
    return ["something stands on the spawn"] if blocked else []


def check_footprint(build, size):
    low, high = score.bounds([point for shell in build.shells for point in shell.points])
    return [] if all(abs(high[axis] - low[axis] - size) <= 2 for axis in (0, 1)) else [f"{high.x - low.x:.1f} by {high.y - low.y:.1f} studs"]


def span(parts) -> tuple:
    return score.bounds([point for part in parts for point in part["shell"].points])


def check_flow(build, _):
    """What the dropper drops lands on the conveyor, and the conveyor ends at the collector."""
    dropper, conveyor, collector = (build.named(pattern) for pattern in ("dropper", "conveyor|belt", "collector"))
    if not (dropper and conveyor and collector):
        return ["a part of the line is missing"]
    (_, _), (low, high), (near, far) = span(dropper), span(conveyor), span(collector)
    above = [part for part in dropper if low.x <= (part["shell"].low.x + part["shell"].high.x) / 2 <= high.x and low.y <= (part["shell"].low.y + part["shell"].high.y) / 2 <= high.y and part["shell"].low.z > high.z]
    problems = [] if above else ["the dropper is not above the conveyor"]
    gap = math.hypot(*(max(near[axis] - high[axis], low[axis] - far[axis], 0) for axis in (0, 1)))
    return problems + ([f"{gap:.1f} studs between conveyor and collector"] if gap > 1 else [])


def check_row(build, pattern):
    """Things in a row share one line and one distance."""
    spots = sorted((sum(span(parts), Vector()) / 2).to_2d().freeze() for parts in build.groups(pattern).values())
    if len(spots) < 3:
        return [f"{len(spots)} in the row"]
    steps = [after - before for before, after in zip(spots, spots[1:])]
    return [] if all((step - steps[0]).length < 0.3 for step in steps) else ["the row is uneven"]


def check_duplicates(build, _):
    seen, twice = set(), 0
    for part in build.parts:
        key = (*[round(value, 1) for value in part["frame"][:3]], *[round(value, 1) for value in part["size"]])
        twice += key in seen
        seen.add(key)
    return [f"{twice} parts lie exactly on another"] if twice else []


def check_shadow_lights(build, most):
    lights = sum(bool(other.get("shadows")) for other in build.others)
    return [f"{lights} lights cast shadows"] if lights > most else []


def check_kept(build, share):
    """Compares with the map before the work: what a player saw there has to be there still."""
    with open(os.path.join(build.folder, "before.json"), encoding="utf-8") as source:
        before = json.load(source)["parts"]
    places = [Vector(part["frame"][:3]) for part in build.parts]
    things = {(*[round(value) for value in part["frame"][:3]],): part for part in before if part["path"] != "Workspace.Baseplate"}
    lost = [part for part in things.values() if not any((Vector(part["frame"][:3]) - place).length < 4 for place in places)]
    return [f"{len(lost)} of {len(things)} things are gone"] if len(lost) > (1 - share) * len(things) else []


EVERY_BUILD = {"anchored": check_anchored, "names": check_names, "flicker": check_flicker, "colored": check_colored}
BY_TASK = {
    "container": check_container, "grounded": check_grounded, "pieces": check_pieces, "counts": check_counts, "reach": check_reach,
    "roofed": check_roofed, "jumps": check_jumps, "checkpoint": check_checkpoint, "island": check_island, "clock": check_clock,
    "spawn": check_spawn, "footprint": check_footprint, "flow": check_flow, "row": check_row, "duplicates": check_duplicates,
    "shadow lights": check_shadow_lights, "kept": check_kept,
}


def grade(task: dict, folder: str) -> dict:
    """Returns the problems for each check of a task. In an empty place every check fails."""
    checks = [(name, check, None) for name, check in EVERY_BUILD.items()] + [(name, BY_TASK[name], value) for name, value in task["checks"].items()]
    build = Build(folder)
    build.folder = folder
    if not build.parts:
        return {name: ["nothing was built"] for name, _, _ in checks}
    return {name: check(build, value) for name, check, value in checks}


if __name__ == "__main__":
    task_id, result_folder, report = sys.argv[sys.argv.index("--") + 1 :]
    with open(report, "w", encoding="utf-8") as output:
        json.dump(grade(score.find_task(task_id), result_folder), output, indent=2)
