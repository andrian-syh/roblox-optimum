# Blender to Roblox workflow

Set Blender up once, check every asset before export, and export with settings Roblox documents. Run the functions below through a connected Blender server or headless Blender; [tool-connections.md](tool-connections.md) covers both and their safety settings. The scripts need Blender 4.5 or later and were tested on 5.2 LTS.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference (Blender manual and exporter source, glTF specification) or a headless Blender test of it, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Scene setup

- Scene Properties: `Unit System` set to `None` and `Rotation` to `Degrees`, so one Blender unit imports as one stud with the 3D Importer's `Scale Unit` left at `Studs` **[Roblox]** ([Blender](https://create.roblox.com/docs/art/blender)).
- Avoid a scene `Unit Scale` of `0.01`; Roblox documents it as an alternative that can cause problems inside Blender **[Roblox]**.
- Model Z-up as Blender expects and let the exporter convert axes.

## Pre-export checklist

Run on every asset before export.

1. **Apply transforms:** Object > Apply > Rotation and Scale, so exported scale is `1` **[Standard]** ([Apply](https://docs.blender.org/manual/en/latest/scene_layout/object/editing/apply.html)).
2. **Normals:** in Edit Mode, Mesh > Normals > Recalculate Outside, then check face orientation for red faces **[Standard]** ([Normals](https://docs.blender.org/manual/en/latest/modeling/meshes/editing/mesh/normals.html)).
3. **Watertight:** Select > Select All by Trait > Non Manifold must select nothing, and no loose vertices or zero-area faces may remain **[Heuristic]**; Roblox requires watertight geometry **[Roblox]**.
4. **N-gons:** triangulate faces with more than four sides, or add a Triangulate modifier; Blender skips tangents for a mesh that has one, and a normal map then does nothing **[Standard]**.
5. **Counts:** read triangles in the Statistics overlay; one material slot; one UV map **[Roblox]**.
6. **Skinning:** Weights > Limit Total set to `4`, then Normalize All **[Roblox]** limit.
7. **Textures:** save generated and packed images to disk first; the FBX exporter embeds only images that have a file **[Standard]**.
8. **Pivot:** origin at the point the asset is placed or held from: bottom center for props, the grip for tools, the agreed corner for modular pieces **[Heuristic]**.

The [measuring script](#measure-a-mesh) reports the numbers for steps 1, 3, 5, and 6.

## Export

Use glTF 2.0 when you want no unit flags and a nested hierarchy, or FBX when you want `MeshPart`s directly under one `Model` and content updates through Open Cloud.

```python
import bpy

def export_roblox_fbx(filepath: str, avatar: bool = False, animated: bool = False) -> None:
    bpy.ops.export_scene.fbx(
        filepath=filepath,
        use_selection=True,
        axis_forward="-Z" if avatar else "Z",
        axis_up="Y",
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_UNITS",
        object_types={"ARMATURE", "MESH", "EMPTY"},
        use_mesh_modifiers=True,
        use_triangles=True,
        use_tspace=True,
        add_leaf_bones=False,
        bake_anim=animated,
        path_mode="COPY",
        embed_textures=True,
    )

def export_roblox_glb(filepath: str, animated: bool = False) -> None:
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_skins=True,
        export_tangents=True,
        export_animations=animated,
    )
```

Roblox documents the FBX settings `Path Mode = Copy` with `Embed Textures` on, `Apply Scalings = FBX Unit Scale`, `Add Leaf Bones` off, and `Bake Animation` off unless the file carries animation **[Roblox]** ([Export requirements](https://create.roblox.com/docs/art/modeling/export-requirements)). `use_tspace` and `export_tangents` write tangents, which normal maps need **[Roblox]** ([SurfaceAppearance](https://create.roblox.com/docs/art/modeling/surface-appearance)). 

**Facing:** for general assets Roblox asks for `Forward = Z Forward` and `Up = Y Up` **[Roblox]** ([Blender](https://create.roblox.com/docs/art/blender)). That puts Blender's front view on `-Z`, the direction Studio calls front. The avatar export pages leave the axes at the exporter default, which faces `+Z` as character bodies require, so pass `avatar=True` for bodies and accessories **[Roblox]** ([Body export](https://create.roblox.com/docs/avatar/character-bodies/export)). GLB has no forward setting and also faces `+Z` **[Standard]**, so check the direction in the import preview and turn general assets there.

**Animation and shape keys:** both functions leave animation out unless `animated` is true; Blender's own defaults include it. `export_apply` applies modifiers but drops shape keys **[Standard]**, so apply modifiers by hand and turn it off for a mesh that needs them.

glTF converts quads and n-gons to triangles on export, and every UV seam and flat-shaded edge adds vertices **[Standard]** ([glTF 2.0 in Blender](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html)). glTF packs roughness and metalness into one image, while Roblox wants separate grayscale maps, so export those maps separately for `SurfaceAppearance`.

## Measure a mesh

Save this as `roblox_mesh.py` and run it headless on a `.blend`, `.glb`, `.gltf`, `.fbx`, or `.obj` file with the command in [tool-connections.md](tool-connections.md#headless-blender). It writes one `check_asset_spec` input per mesh. In a live session, call `measure_object` and return the result instead.

```python
import json
import os
import sys

import bmesh
import bpy

WELD_DISTANCE = 0.0001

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

def count_open_edges(mesh: bpy.types.Mesh) -> int:
    welded = bmesh.new()
    try:
        welded.from_mesh(mesh)
        bmesh.ops.remove_doubles(welded, verts=welded.verts, dist=WELD_DISTANCE)
        return sum(not edge.is_manifold for edge in welded.edges)
    finally:
        welded.free()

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

def largest_texture(mesh: bpy.types.Mesh) -> int | None:
    trees = [material.node_tree for material in mesh.materials if material and material.node_tree]
    images = [node.image for tree in trees for node in tree.nodes if node.type == "TEX_IMAGE" and node.image]
    return max((max(image.size) for image in images), default=0) or None

def measure_object(source: bpy.types.Object) -> dict:
    evaluated = source.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    try:
        mesh.calc_loop_triangles()
        spec = {
            "triangles": len(mesh.loop_triangles),
            "scale": max(source.matrix_world.to_scale(), key=lambda axis: abs(axis - 1)),
            "materialCount": len({polygon.material_index for polygon in mesh.polygons}),
            "uvSetCount": len(mesh.uv_layers),
            "bonesPerVertex": count_influences(source, mesh),
            "textureSize": largest_texture(mesh),
        }
        if not source.name.endswith("_OuterCage"):
            spec["nonManifoldEdges"] = count_open_edges(mesh)
        return {field: value for field, value in spec.items() if value is not None}
    finally:
        evaluated.to_mesh_clear()

def main(source_path: str, report_path: str) -> None:
    load_source(source_path)
    report = {item.name: measure_object(item) for item in bpy.context.scene.objects if item.type == "MESH"}
    if not report:
        raise ValueError(f"no mesh in {source_path}")
    with open(report_path, "w", encoding="utf-8") as output:
        json.dump(report, output, indent=2)

if __name__ == "__main__":
    main(*sys.argv[sys.argv.index("--") + 1 :])
```

- It measures the mesh with modifiers applied, and welds a copy first, so UV seams split by glTF do not count as holes.
- It counts only deforming bones as influences, and skips the open edge count for an `_OuterCage`, which does not need to be watertight **[Roblox]** ([Character bodies](https://create.roblox.com/docs/avatar/character-bodies/specifications)).
- Add what it cannot know before you call the tool: `kind`, `bodyPart`, `marketplace`, `normalMapConvention`, and `collisionFidelity`.

## Intake for every mesh

Use the same steps whether the mesh came from Blender, another tool, a library, or a generator:

1. **Rights:** the licence allows this use. Generated meshes go through the licence gate in [generative-3d.md](generative-3d.md#licence-gate).
2. **Measure** with the script above.
3. **Repair:** close holes, merge materials into one, and keep one UV map. To cut triangles, add a Decimate modifier with a ratio of target over current count, then measure again; it keeps UVs and bone weights **[Standard]**. A remesh or retopology creates a new surface, so unwrap it and bake the textures again.
4. **Check** every mesh with `check_asset_spec`, and fix or accept each finding by name.
5. **Preview** in the 3D Importer with `Upload to Roblox` off, and look at size, facing, pivot, and shading.
6. **Import** after the user agrees. Roblox's `rbx-import-asset` skill uploads a `.glb` or `.fbx` from an approved folder, waits for moderation, and fixes scale, rotation, and missing textures. The upload is permanent, and Open Cloud cannot delete it **[Roblox]** ([Import a 3D model](https://create.roblox.com/docs/studio/mcp-open-cloud)).
7. **Compare** the imported asset with the source, then reuse that one asset for every copy.

## Studio 3D Importer

| Format | Carries | Result in Studio |
| :--- | :--- | :--- |
| `.fbx` | Hierarchy, PBR textures, cages, rigs, animation, vertex color | `MeshPart`s directly under the top `Model` |
| `.gltf` / `.glb` | Hierarchy, PBR textures, cages, rigs, animation, vertex color | A `Model` per mesh, one `MeshPart` per primitive |
| `.obj` | One static mesh | One `MeshPart` |

All **[Roblox]** ([3D Importer](https://create.roblox.com/docs/studio/importer)).

- `Ignore Vertex Colors` is off by default; turn it on when vertex colors are only working data.
- When a glTF node and its mesh share a name, the Importer appends `_Node`.
- The Importer does not de-duplicate repeated geometry. Export each modular piece once and duplicate it in Studio so copies share `MeshContent` and batch.
- Turn on `Import as Package` only when the asset is ready to share across places.

## Open Cloud uploads

The Assets API takes `Model` uploads as `.fbx`, `.gltf`, `.glb`, `.rbxm`, or `.rbxmx` up to `20 MB` per call, and only `.fbx` content can be updated later **[Roblox]** ([Assets API usage](https://create.roblox.com/docs/cloud/guides/usage-assets)). Uploaded assets cannot be deleted, so never upload to test a setting.

## Proof

1. The checklist and the intake steps pass, with the measured numbers recorded for each asset.
2. The imported asset in Studio has scale `1`, faces the right way, sits at the expected pivot, and shows its normal map under the game's lighting.
3. `check_asset_spec` returns clean, or only findings you have decided to accept.
