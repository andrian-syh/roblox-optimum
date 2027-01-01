# Blender to Roblox workflow

Set Blender up once, check every asset before export, and export with settings Roblox documents. Run the functions below through a connected Blender server or headless Blender; [tool-connections.md](tool-connections.md) covers both and their safety settings. The scripts need Blender 4.5 or later. The mesh check was tested on 4.5 LTS.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference (Blender manual and exporter source, glTF specification) or a headless Blender test of it, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Scene setup

- Scene Properties: `Unit System` set to `None` and `Rotation` to `Degrees`, so one Blender unit imports as one stud with the 3D Importer's `Scale Unit` left at `Studs` **[Roblox]** ([Blender](https://create.roblox.com/docs/art/blender)).
- Avoid a scene `Unit Scale` of `0.01`; Roblox documents it as an alternative that can cause problems inside Blender **[Roblox]**.
- Model Z-up as Blender expects and let the exporter convert axes.

## Pre-export checklist

Run on every asset before export.

1. **Apply transforms:** Object > Apply > Rotation and Scale, so exported scale is `1`. From Blender 5.1, applying a mirrored scale also turns the normals, so do not turn them again **[Standard]** ([Apply](https://docs.blender.org/manual/en/latest/scene_layout/object/editing/apply.html)).
2. **Normals:** in Edit Mode, Mesh > Normals > Recalculate Outside, then check face orientation for red faces **[Standard]** ([Normals](https://docs.blender.org/manual/en/latest/modeling/meshes/editing/mesh/normals.html)).
3. **Watertight:** Select > Select All by Trait > Non Manifold must select nothing, and no loose vertices or zero-area faces may remain **[Heuristic]**; Roblox requires watertight geometry **[Roblox]**.
4. **N-gons:** triangulate faces with more than four sides, or add a Triangulate modifier; Blender skips tangents for a mesh that has one, and a normal map then does nothing **[Standard]**.
5. **Counts:** read triangles in the Statistics overlay; one material slot; one UV map with every UV inside 0 to 1 **[Roblox]**.
6. **Skinning:** Weights > Limit Total set to `4`, then Normalize All **[Roblox]** limit.
7. **Textures:** save generated and packed images to disk first; the FBX exporter embeds only images that have a file **[Standard]**.
8. **Pivot:** origin at the point the asset is placed or held from: bottom center for props, the grip for tools, the agreed corner for modular pieces **[Heuristic]**.

The [measuring script](#measure-a-mesh) checks steps 1, 2, 3, 5, and 6.

## Export

Use glTF 2.0 when you want no unit flags and a nested hierarchy, or FBX when you want `MeshPart`s directly under one `Model` and content updates through Open Cloud.

```python
import bpy

def export_roblox_fbx(filepath: str, animated: bool = False) -> None:
    bpy.ops.export_scene.fbx(
        filepath=filepath,
        use_selection=True,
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

**Facing:** the 3D Importer reads the axes from the file. In a Studio import of one static test model, FBX with the exporter's default axes, FBX with `Z Forward`, and GLB all arrived the same: Blender's front view faced Studio's front (`-Z`), at one stud per unit, with `World Forward` on `Front` and `World Up` on `Top` **[Roblox]**. Roblox's Blender page asks for `Z Forward` ([Blender](https://create.roblox.com/docs/art/blender)) and its avatar export pages do not mention the setting, so the function keeps the default. If an asset arrives turned, check its rotation is applied before you change an axis.

**Animation and shape keys:** both functions leave animation out unless `animated` is true; Blender's own defaults include it. `export_apply` applies modifiers but drops shape keys **[Standard]**, so apply modifiers by hand and turn it off for a mesh that needs them.

glTF converts quads and n-gons to triangles on export, and every UV seam and flat-shaded edge adds vertices **[Standard]** ([glTF 2.0 in Blender](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html)). glTF packs roughness and metalness into one image, while Roblox wants separate grayscale maps, so export those maps separately for `SurfaceAppearance`.

## Measure a mesh

[`scripts/roblox_mesh.py`](../scripts/roblox_mesh.py) in this skill measures a `.blend`, `.glb`, `.gltf`, `.fbx`, or `.obj` file. A prop takes about two seconds, and a dense mesh of 100,000 triangles up to half a minute. Run it on the exported file, not on your scene, so that it sees what Roblox gets:

```bash
blender --background --factory-startup --disable-autoexec --offline-mode --python-exit-code 1 --python <skill folder>/scripts/roblox_mesh.py -- model.fbx report.json model.png
```

1. Read what it prints. Each `FIX` line names a fault with its place: a piece that hangs in the air and its gap, faces that flicker, faces turned inward, open edges, UVs outside 0 to 1, or an FBX that arrives 100 times too large. Each `LOOK` line is a question for you.
2. Repair every `FIX` in the script or file that made the model, export, and run it again. After three rounds without progress, rebuild that piece instead.
3. Look at the picture once the list is empty. It shows four sides next to a figure of 5 studs, for what numbers cannot judge: proportions, silhouette, and whether it looks like what was asked for.
4. Pass each entry of `report.json` to `check_asset_spec`, and add what the script cannot know: `kind`, `bodyPart`, `marketplace`, `normalMapConvention`, and `collisionFidelity`.

- An edge is open when an odd number of faces meets there, which happens at the rim of a hole and around a wall inside the mesh. UV seams split by glTF and closed shells that touch do not count, so never move a part only to lower this number.
- The ground and the largest piece hold the rest. The gap between two meshes of a model counts when it is under half a stud, so pieces of a kit that stand apart are fine.
- Only deforming bones count as influences. An `_OuterCage` is not checked for holes, because it does not need to be watertight **[Roblox]** ([Character bodies](https://create.roblox.com/docs/avatar/character-bodies/specifications)).
- It opens another file and adds a camera. With a live Blender session, save a copy and run it on the copy.

## Intake for every mesh

Use the same steps whether the mesh came from Blender, another tool, a library, or a generator:

1. **Rights:** the licence allows this use. Generated meshes go through the licence gate in [generative-3d.md](generative-3d.md#licence-gate).
2. **Measure** with the script above, and repair each `FIX` it prints.
3. **Repair:** close holes, merge materials into one, and keep one UV map. To cut triangles, add a Decimate modifier with a ratio of target over current count, then measure again; it keeps UVs and bone weights **[Standard]**. A remesh or retopology creates a new surface, so unwrap it and bake the textures again.
4. **Check** every mesh with `check_asset_spec`, and fix or accept each finding by name.
5. **Preview** in the 3D Importer with `Upload to Roblox` off, and look at size, facing, pivot, and shading.
6. **Import** after the user agrees. Roblox's `rbx-import-asset` skill uploads a `.glb` or `.fbx` from an approved folder, waits for moderation, and fixes scale, rotation, and missing textures. That skill takes source units for metres and scales to metres divided by `0.28`. This workflow models one unit as one stud, so name the height in studs that you measured as the expected size, or a correct asset can end up `3.57` times too large. The upload is permanent, and Open Cloud cannot delete it **[Roblox]** ([Import a 3D model](https://create.roblox.com/docs/studio/mcp-open-cloud)).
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
- Export each modular piece once and duplicate it in Studio, so copies surely share `MeshContent` and batch. When a file holds copies of one piece, compare their `MeshContent` after the import.
- **Reimport** finds a mesh by its path and name, so keep object names unique and stable: a renamed object arrives as a second `MeshPart`. Name texture files with their map, such as `crate_normal.png`, because a file without a known suffix becomes the color map. Keep automatic reimport off while you export in a loop: each change uploads a new asset **[Roblox]** ([Reimport](https://create.roblox.com/docs/art/modeling/reimport)).
- The Importer anchors nothing, sets the pivot to the scene origin, and has `Upload to Roblox` on by default.
- Turn on `Import as Package` only when the asset is ready to share across places.

## Open Cloud uploads

The Assets API takes `Model` uploads as `.fbx`, `.gltf`, `.glb`, `.rbxm`, or `.rbxmx` up to `20 MB` per call, and only `.fbx` content can be updated later **[Roblox]** ([Assets API usage](https://create.roblox.com/docs/cloud/guides/usage-assets)). Uploaded assets cannot be deleted, so never upload to test a setting.

## Proof

1. The checklist and the intake steps pass, with the measured numbers recorded for each asset.
2. The imported asset in Studio has scale `1`, faces the right way, sits at the expected pivot, and shows its normal map under the game's lighting.
3. `check_asset_spec` returns clean, or only findings you have decided to accept.
