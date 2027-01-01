/**
 * Runs the scripts of ugc-3d in a real Blender: the export functions of blender-workflow.md, and the
 * mesh check on models with one planted fault each and on correct models that look like them.
 * Without Blender the tests are skipped.
 */

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { findBlender, runBlender } from "../evals/3d/blender.mjs";


const blender = findBlender();
const skip = blender ? false : "set BLENDER to the Blender executable";
const PAGE = new URL("../packs/art-3d-ugc/skills/ugc-3d/references/blender-workflow.md", import.meta.url);
const dir = mkdtempSync(join(tmpdir(), "roblox-mesh-"));
const script = fileURLToPath(new URL("../packs/art-3d-ugc/skills/ugc-3d/scripts/roblox_mesh.py", import.meta.url));
after(() => rmSync(dir, { recursive: true, force: true }));

const FIXTURES = `
import json
import sys

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[-2])
import roblox_mesh

SIDES = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]

def box(x, z=0):
    return [(x + dx, dy, z + dz) for dz in (0, 1) for dx, dy in ((0, 0), (1, 0), (1, 1), (0, 1))]

def add(name, *shells, merged=False):
    vertices, faces = [], []
    for points, sides in shells:
        start = len(vertices)
        vertices += points
        faces += [tuple(vertices.index(points[i]) if merged else start + i for i in side) for side in sides]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))

bpy.ops.wm.read_factory_settings(use_empty=True)
add("closed", (box(0), SIDES))
add("lid missing", (box(0), SIDES[:1] + SIDES[2:]))
add("boxes sharing an edge", (box(0), SIDES), (box(1, 1), SIDES))
add("boxes sharing a side", (box(0), SIDES), (box(1), SIDES))
add("boxes merged at an edge", (box(0), SIDES), (box(1, 1), SIDES), merged=True)
two_cells = [(x, y, z) for z in (0, 1) for x, y in ((0, 0), (1, 0), (2, 0), (2, 1), (1, 1), (0, 1))]
shell = [(0, 5, 4, 1), (1, 4, 3, 2), (6, 7, 10, 11), (7, 8, 9, 10), (0, 1, 7, 6), (1, 2, 8, 7), (2, 3, 9, 8), (3, 4, 10, 9), (4, 5, 11, 10), (5, 0, 6, 11)]
add("wall inside", (two_cells, shell + [(1, 4, 10, 7)]))
with open(sys.argv[-1], "w", encoding="utf-8") as output:
    json.dump({item.name: roblox_mesh.read_object(item)[0]["nonManifoldEdges"] for item in bpy.context.scene.objects}, output)
bpy.data.objects["closed"].select_set(True)
bpy.ops.export_scene.gltf(filepath=sys.argv[-1] + ".glb", export_format="GLB", use_selection=True)
`;

test("counts holes and inner walls, and not closed shells that only touch", { skip }, () => {
  const builder = join(dir, "fixtures.py");
  const counts = join(dir, "counts.json");
  writeFileSync(builder, FIXTURES);
  runBlender(blender, builder, dirname(script), counts);
  assert.deepEqual(JSON.parse(readFileSync(counts, "utf8")), {
    closed: 0,
    "lid missing": 4,
    "boxes sharing an edge": 0,
    "boxes sharing a side": 0,
    "boxes merged at an edge": 0,
    "wall inside": 4,
  });

  const report = join(dir, "report.json");
  runBlender(blender, script, `${counts}.glb`, report);
  const [spec] = Object.values(JSON.parse(readFileSync(report, "utf8")));
  assert.deepEqual([spec.triangles, spec.nonManifoldEdges], [12, 0], "seams that glTF splits are not holes");
});

const MODELS = `
import sys

import bpy

SIDES = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
WOOD, RED = (0.4, 0.2, 0.1, 1), (0.8, 0.1, 0.1, 1)

def model(name, *boxes):
    """Each box is its low corner, its size, and its color. One of them may have a side turned inward."""
    vertices, faces, colors = [], [], []
    for (x, y, z), (width, depth, height), color, *turned in boxes:
        start = len(vertices)
        vertices += [(x + dx * width, y + dy * depth, z + dz * height) for dz in (0, 1) for dx, dy in ((0, 0), (1, 0), (1, 1), (0, 1))]
        faces += [tuple(start + i for i in (reversed(side) if turned and number == 1 else side)) for number, side in enumerate(SIDES)]
        colors += [color] * 24
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    paint = mesh.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
    for spot, color in zip(paint.data, colors):
        spot.color = color
    layer = mesh.uv_layers.new()
    for entry in layer.data:
        entry.uv = (2.5, 0.5) if name == "tiled" else (0.5, 0.5)
    item = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(item)
    return item

BODY = ((0, 0, 1), (4, 8, 2), WOOD)
CASES = {
    "correct": [("body", ((0, 0, 0), (4, 4, 2), WOOD), ((1, 1, 1.9), (2, 2, 1), RED))],
    "lamps on a body": [("body", ((0, 0, 0), (4, 8, 2), WOOD)), ("lamps", ((0.2, -0.3, 1), (1, 0.4, 0.5), RED), ((2.8, -0.3, 1), (1, 0.4, 0.5), RED))],
    "wheels beside a body": [("body", BODY), ("wheel", ((-1.2, 0, 0), (1, 2, 2), RED))],
    "pieces of a kit": [("wall", ((0, 0, 0), (8, 1, 10), WOOD)), ("rail", ((20, 0, 1), (8, 1, 3), RED))],
    "floating knob": [("chest", ((0, 0, 0), (4, 4, 2), WOOD), ((1, -0.5, 1), (0.3, 0.3, 0.3), RED))],
    "wing beside the body": [("body", ((0, 0, 0), (4, 4, 2), WOOD)), ("wing", ((4.2, 1, 1), (3, 1, 0.2), RED))],
    "red plate in the front": [("chest", ((0, 0, 0), (4, 4, 2), WOOD), ((1, 0, 1), (1, 1, 0.5), RED))],
    "brown plate in the front": [("chest", ((0, 0, 0), (4, 4, 2), WOOD), ((1, 0, 1), (1, 1, 0.5), WOOD))],
    "red plate at the bottom": [("chest", ((0, 0, 0), (4, 4, 2), WOOD), ((1, 1, 0), (1, 1, 0.5), RED))],
    "side turned inward": [("chest", ((0, 0, 0), (4, 4, 2), WOOD, True))],
    "tiled": [("tiled", ((0, 0, 0), (4, 4, 2), WOOD))],
    "centimeters": [("chest", ((0, 0, 0), (4, 4, 2), WOOD))],
}
for label, parts in CASES.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for part in parts:
        model(*part)
    bpy.ops.export_scene.fbx(filepath=f"{sys.argv[-1]}/{label}.fbx", apply_scale_options="FBX_SCALE_NONE" if label == "centimeters" else "FBX_SCALE_UNITS")
`;
const FAULTS = {
  correct: [],
  "lamps on a body": [],
  "wheels beside a body": [],
  "pieces of a kit": [],
  "floating knob": [/FIX chest: the piece at \(1\.\d, -0\.\d, 1\.\d\) ends 0\.20 studs before chest/],
  "wing beside the body": [/FIX wing: .* ends 0\.20 studs before body/],
  "red plate in the front": [/FIX chest: two faces of different color share a plane at \(1\.\d, 0\.0, 1\.\d\)/],
  "brown plate in the front": [],
  "red plate at the bottom": [],
  "side turned inward": [/FIX chest: faces turned inward on 1 pieces/],
  tiled: [/FIX tiled: UVs leave the texture by 1\.5/],
  centimeters: [/FIX the file: it counts in units of 1 cm, so it arrives 100 times too large/],
};

test("the export functions of the page write files that the mesh check accepts", { skip }, () => {
  const scripts = [...readFileSync(PAGE, "utf8").matchAll(/```python\r?\n([\s\S]*?)```/g)].map(([, code]) => code);
  assert.equal(scripts.length, 1, "a new script on the page needs a test too");
  const exporter = join(dir, "export.py");
  const box = "bpy.ops.wm.read_factory_settings(use_empty=True)\nbpy.ops.mesh.primitive_cube_add(size=4, location=(0, 0, 2), calc_uvs=True)\n";
  writeFileSync(exporter, `import sys\n${scripts[0]}\n${box}export_roblox_fbx(sys.argv[-1] + "/page.fbx")\nexport_roblox_glb(sys.argv[-1] + "/page.glb")\n`);
  runBlender(blender, exporter, dir);
  for (const file of ["page.fbx", "page.glb"]) {
    assert.match(runBlender(blender, script, join(dir, file), join(dir, "page.json")), /4\.0 by 4\.0 by 4\.0 studs\r?\n {2}No faults found/, file);
  }
});

test("reads the unit of an FBX in text form, which Blockbench writes", { skip }, () => {
  const reader = join(dir, "units.py");
  const text = (unit) => `; FBX 7.3.0 project file\nGlobalSettings:  {\n\tP: "UnitScaleFactor", "double", "Number", "",${unit}\n\tP: "TimeMode", "enum", "", "",0\n}\nDefinitions:  {\n}\n`;
  writeFileSync(join(dir, "studs.fbx"), text(100));
  writeFileSync(join(dir, "cm.fbx"), text(1));
  writeFileSync(join(dir, "none.fbx"), "; FBX 7.3.0 project file\nDefinitions:  {\n}\n");
  writeFileSync(reader, `import sys\nsys.dont_write_bytecode = True\nsys.path.insert(0, sys.argv[-2])\nimport roblox_mesh\nprint("UNITS", [roblox_mesh.fbx_unit(f"{sys.argv[-1]}/{name}.fbx") for name in ("studs", "cm", "none")])\n`);
  assert.match(runBlender(blender, reader, dirname(script), dir), /UNITS \[100\.0, 1\.0, 100\.0\]/);
});

test("names each fault in the shape with its place, and leaves correct models alone", { skip }, async (t) => {
  const builder = join(dir, "models.py");
  writeFileSync(builder, MODELS);
  runBlender(blender, builder, dir);
  for (const [label, expected] of Object.entries(FAULTS)) {
    await t.test(label, () => {
      const picture = join(dir, `${label}.png`);
      const printed = runBlender(blender, script, join(dir, `${label}.fbx`), join(dir, `${label}.json`), ...(label === "correct" ? [picture] : []));
      const fixes = printed.split("\n").filter((line) => line.includes("FIX ") && !line.includes("Repair every"));
      assert.equal(fixes.length, expected.length, printed);
      expected.forEach((pattern, number) => assert.match(fixes[number], pattern));
      assert.equal(existsSync(picture), label === "correct");
    });
  }
});
