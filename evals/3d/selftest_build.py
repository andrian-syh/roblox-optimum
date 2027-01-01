"""
Tests build.py like selftest.py tests score.py: places with one planted fault each, and correct
ones that look like them.

Usage: blender --background --factory-startup --python selftest_build.py
"""

import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build
import score

WOOD, RED, LEAF = [0.4, 0.2, 0.1], [0.8, 0.1, 0.1], [0.1, 0.5, 0.1]
DAY = {"ClockTime": 17}


def part(path, size, spot, color=WOOD, anchored=True, solid=True, cls="Part", shape="Block", ground=0, turn=(1, 0, 0, 0, 1, 0, 0, 0, 1), material="Wood", clear=0):
    """A part that stands on its spot."""
    x, y, z = spot
    return {"path": f"Workspace.{path}", "class": cls, "shape": shape, "size": list(size), "frame": [x, y + size[1] / 2, z, *turn], "color": color, "material": material, "clear": clear, "anchored": anchored, "solid": solid, "shadow": True, "ground": ground}


def place(parts, others=(), light=DAY, terrain=None, baseplate=True):
    floor = [part("Baseplate", (2048, 16, 2048), (0, -16, 0), [0.35] * 3, material="Plastic"), part("SpawnLocation", (12, 1, 12), (0, 0, 0), cls="SpawnLocation")]
    return {"parts": [*(floor if baseplate else floor[1:]), *parts], "others": list(others), "light": light, "terrain": terrain or {"cells": 0, "spots": []}, "player": {"speed": 16, "height": 7.2, "power": 50, "usesPower": False, "gravity": 196.2}}


def house(door=5.0, inner=4.0, roof=True, lift=0.0, extra=(), chairs=2, sill=0.0, prefix="House"):
    """Two rooms behind each other: the front door at z 50, and a door in the wall at z 60."""
    def wall(name, width, x, z, height=10, y=0.0):
        return part(f"{prefix}.{name}", (width, height, 1), (x, y, z))

    side = (20 - door) / 2
    through = (19 - inner) / 2
    parts = [
        part(f"{prefix}.Floor", (18, 0.4, 18), (0, 0, 60), LEAF),
        wall("FrontLeft", side, -10 + side / 2, 50.5), wall("FrontRight", side, 10 - side / 2, 50.5), wall("FrontTop", door, 0, 50.5, 3, 7),
        wall("Back", 20, 0, 69.5), part(f"{prefix}.Left", (1, 10, 18), (-9.5, 0, 60)), part(f"{prefix}.Right", (1, 10, 18), (9.5, 0, 60)),
        wall("InnerLeft", through, -9 + through / 2, 60), wall("InnerRight", through, 9 - through / 2, 60),
        part(f"{prefix}.Table", (3, 2, 3), (-5, 0.4 + lift, 55), RED), part(f"{prefix}.Bed", (4, 1.5, 6), (5, 0.4, 65), RED), part(f"{prefix}.WindowBack", (4, 3, 1.2), (0, 4, 69.5), LEAF, clear=0.5),
        *[part(f"{prefix}.Chair{i + 1}.Seat", (1.5, 1.5, 1.5), (-5 + i * 4, 0.4, 58), LEAF) for i in range(chairs)],
    ]
    if roof:
        parts.append(part(f"{prefix}.Roof", (22, 1, 22), (0, 10, 60), RED))
    if sill:
        parts.append(part(f"{prefix}.Sill", (door, sill, 1), (0, 0, 50.5)))
    return place([*parts, *extra])


def obby(gaps=(4, 5, 6, 7, 8), rise=0.0, checkpoint=True, color=RED):
    parts, z = [], 40.0
    for number in range(len(gaps) + 1):
        parts.append(part(f"Stage1.Platform{number + 1}", (6, 1, 6), (0, 30 + number * rise, z), [color, WOOD, LEAF][number % 3], ground=0))
        z += 6 + (gaps[number] if number < len(gaps) else 0)
    if checkpoint:
        parts.append(part("Stage1.Checkpoint", (4, 0.5, 4), (0, 31 + len(gaps) * rise, z - 6), LEAF, cls="SpawnLocation"))
    return place(parts)


def lobby(radius=60, clock=17, trees=12, sunk=0.0, blocked=False, sand=True):
    spots = []
    for x in range(-128, 129, 8):
        for z in range(-128, 129, 8):
            away = (x * x + z * z) ** 0.5
            spots.append([x, z, 4 if away < radius else 0, "Grass" if away < radius - 12 else ("Sand" if sand else "Grass") if away < radius else "Water"])
    ring = [part(f"Lobby.Tree{i + 1}.Trunk", (1, 6, 1), (-44 + i * 8, 4 + sunk, 30), ground=4) for i in range(trees)]
    shops = [part(f"Lobby.Shop{i + 1}.Counter", (6, 4, 3), (-20 + i * 20, 4, 24), RED, ground=4) for i in range(3)]
    rocks = [part(f"Lobby.Rock{i + 1}", (3, 2, 3), (-30 + i * 30, 4, -20), LEAF, ground=4, shape="Ball") for i in range(3)]
    built = place([*ring, *shops, *rocks, part("Lobby.Paths.Path1", (4, 0.3, 20), (0, 4, 12), WOOD, ground=4)], light={"ClockTime": clock}, terrain={"cells": 9, "spots": spots}, baseplate=False)
    built["parts"][0]["frame"][1] = 4.5
    if blocked:
        built["parts"].append(part("Lobby.Sign", (4, 2, 4), (0, 7, 0), RED, ground=4))
    return built


def tycoon(size=60, reach=0.0, aside=0.0, uneven=0.0):
    half = size / 2 - 0.5
    fence = [part(f"Plot.Fence{i + 1}", dims, (x, 0, 60 + z)) for i, (dims, x, z) in enumerate([((size, 4, 1), 0, half), ((1, 4, size - 2), -half, 0), ((1, 4, size - 2), half, 0), ((size / 2 - 5, 4, 1), -size / 4 - 2.5, -half), ((size / 2 - 5, 4, 1), size / 4 + 2.5, -half)])]
    line = [part("Plot.Conveyor", (4, 1, 30), (0, 0, 60), LEAF), part("Plot.Dropper.Leg", (1, 8, 1), (-4, 0, 48)), part("Plot.Dropper.Arm", (5 + aside, 2, 2), (-2 - aside / 2, 8, 48), RED), part("Plot.Collector", (6, 4, 3), (0, 0, 76.5 + reach), RED)]
    buttons = [part(f"Plot.Button{i + 1}", (3, 0.5, 3), (12, 0, 50 + i * 8 + (uneven if i == 2 else 0)), RED) for i in range(3)]
    return place([*fence, *line, *buttons])


def cleanup(falling=0, twice=0, lamps=0, lost=0):
    parts = [part(f"Map.House{i + 1}.Wall", (4, 8, 4), (i * 10, 0, 40), [WOOD, RED, LEAF][i % 3], anchored=i >= falling) for i in range(20 - lost)]
    parts += [dict(parts[i]) for i in range(twice)]
    return place(parts, [{"path": "Workspace.Map.Lamp", "class": "PointLight", "shadows": i < lamps} for i in range(20)])


plate = [part("House.Sign", (2, 2, 0.5), (-6, 3, 50.25), RED)]
tilted = (0.9397, 0, 0.342, 0, 1, 0, -0.342, 0, 0.9397)
CASES = [
    ("correct house", "house", house(), []),
    ("unanchored table", "house", house(extra=[part("House.Vase", (1, 1, 1), (-5, 2.4, 55), LEAF, anchored=False)]), ["anchored"]),
    ("default names", "house", house(extra=[part("House.Part", (1, 1, 1), (-5 + i, 0.4, 67), LEAF) for i in range(3)]), ["names"]),
    ("sign flush with the wall", "house", house(extra=plate), ["flicker"]),
    ("table in the air", "house", house(lift=1.0), ["grounded"]),
    ("lamp a hair above the table", "house", house(extra=[part("House.Lamp", (1, 1, 1), (-5, 2.48, 55), LEAF)]), []),
    ("part left far below the map", "house", house(extra=[part("House.Template", (1, 1, 1), (0, -1000000, 60), LEAF)]), ["grounded"]),
    ("part outside the model", "house", house(extra=[part("Lamp", (1, 6, 1), (20, 0, 50), RED)]), ["container"]),
    ("a bedroom without a bed", "house", {**house(), "parts": [{**item, "path": item["path"].replace("House.Bed", "House.Bedroom.Shelf")} for item in house()["parts"]]}, ["counts", "reach"]),
    ("one chair", "house", house(chairs=1), ["counts"]),
    ("no roof", "house", house(roof=False), ["pieces", "roofed"]),
    ("front door too narrow", "house", house(door=1.5), ["reach"]),
    ("inner door too narrow", "house", house(inner=1.5), ["reach"]),
    ("low sill", "house", house(sill=1.0), []),
    ("sill too high to step over", "house", house(sill=3.5), ["reach"]),
    ("correct obby", "obby", obby(), []),
    ("jump too far", "obby", obby((4, 5, 6, 7, 12)), ["jumps"]),
    ("jump too high", "obby", obby((1.5, 1.6, 1.7, 1.8, 2), rise=9), ["jumps"]),
    ("jumps that get easier", "obby", obby((8, 7, 6, 5, 4)), ["jumps"]),
    ("steps instead of jumps", "obby", obby((0.5, 5, 6, 7, 8)), ["jumps"]),
    ("no checkpoint", "obby", obby(checkpoint=False), ["checkpoint"]),
    ("correct lobby", "lobby", lobby(), []),
    ("trees sunk into the ground", "lobby", lobby(sunk=-1), []),
    ("spawn outside the folder", "lobby", {**lobby(), "parts": [{**item, "path": item["path"].replace("SpawnLocation", "LobbySpawn")} for item in lobby()["parts"]]}, []),
    ("floating trees", "lobby", lobby(sunk=1), ["grounded"]),
    ("small island", "lobby", lobby(radius=35), ["island"]),
    ("no beach", "lobby", lobby(sand=False), ["island"]),
    ("noon", "lobby", lobby(clock=12), ["clock"]),
    ("ten trees", "lobby", lobby(trees=10), ["counts"]),
    ("sign over the spawn", "lobby", lobby(blocked=True), ["grounded", "spawn"]),
    ("correct plot", "tycoon", tycoon(), []),
    ("plot too large", "tycoon", tycoon(size=70), ["footprint"]),
    ("collector away from the conveyor", "tycoon", tycoon(reach=4), ["flow"]),
    ("uneven buttons", "tycoon", tycoon(uneven=3), ["row"]),
    ("clean map", "cleanup", cleanup(), []),
    ("parts that still fall", "cleanup", cleanup(falling=3), ["anchored"]),
    ("parts twice in one place", "cleanup", cleanup(twice=3), ["duplicates"]),
    ("too many shadows", "cleanup", cleanup(lamps=12), ["shadow lights"]),
    ("things removed", "cleanup", cleanup(lost=3), ["kept"]),
]

failed = 0
for label, task_id, built, expected in CASES:
    with tempfile.TemporaryDirectory() as folder:
        for name, content in (("place.json", built), ("before.json", cleanup())):
            with open(os.path.join(folder, name), "w", encoding="utf-8") as output:
                json.dump(content, output)
        problems = build.grade(score.find_task(task_id), folder)
    found = [name for name, why in problems.items() if why]
    if found != expected:
        failed += 1
        print(f"SELFTEST {label}: expected {expected}, found { {name: problems[name][:2] for name in found} }")
print(f"SELFTEST {len(CASES) - failed} of {len(CASES)} cases as expected")
sys.exit(1 if failed else 0)
