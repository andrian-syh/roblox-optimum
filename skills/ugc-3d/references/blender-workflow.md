# Blender to Roblox workflow

Set Blender up once, check every asset before export, and export with settings Roblox documents. Use `blender-mcp` to inspect and export when it is connected, or the standalone `bpy` functions below for repeatable batch exports.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference (Blender manual, glTF specification), **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Scene setup

- Scene Properties: `Unit System` set to `None` and `Rotation` to `Degrees`, so one Blender unit imports as one stud with the 3D Importer's `Scale Unit` left at `Studs` **[Roblox]** ([Blender](https://create.roblox.com/docs/art/blender)).
- Avoid a scene `Unit Scale` of `0.01`; Roblox documents it as an alternative that can cause problems inside Blender **[Roblox]**.
- Model Z-up as Blender expects and let the exporter convert axes.

## Pre-export checklist

Run on every asset before export; `blender-mcp` can run each step and report the numbers.

1. **Apply transforms:** Object > Apply > Rotation and Scale, so exported scale is `1` **[Standard]** ([Apply](https://docs.blender.org/manual/en/latest/scene_layout/object/editing/apply.html)).
2. **Normals:** in Edit Mode, Mesh > Normals > Recalculate Outside, then check face orientation for red faces **[Standard]** ([Normals](https://docs.blender.org/manual/en/latest/modeling/meshes/editing/mesh/normals.html)).
3. **Watertight:** Select > Select All by Trait > Non Manifold must select nothing, and no loose vertices or zero-area faces may remain **[Heuristic]**; Roblox requires watertight geometry **[Roblox]**.
4. **Counts:** read triangles in the Statistics overlay; one material slot; one UV map **[Roblox]**.
5. **Skinning:** Weights > Limit Total set to `4`, then Normalize All **[Roblox]** limit.
6. **Pivot:** origin at the point the asset is placed or held from: bottom center for props, the grip for tools, the agreed corner for modular pieces **[Heuristic]**.

Pass the measured values to `check_asset_spec`.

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
        use_tspace=True,
        add_leaf_bones=False,
        bake_anim=animated,
        path_mode="COPY",
        embed_textures=True,
    )

def export_roblox_glb(filepath: str) -> None:
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_skins=True,
        export_tangents=True,
    )
```

Roblox documents the FBX settings `Path Mode = Copy` with `Embed Textures` on, `Apply Scalings = FBX Unit Scale`, `Add Leaf Bones` off, and `Bake Animation` off unless the file carries animation **[Roblox]** ([Export requirements](https://create.roblox.com/docs/art/modeling/export-requirements)). `use_tspace` and `export_tangents` write tangents, which normal maps need **[Roblox]** ([SurfaceAppearance](https://create.roblox.com/docs/art/modeling/surface-appearance)). Axes stay at the exporter defaults; if an import arrives rotated, fix the axes once and keep them for the whole project **[Heuristic]**.

glTF converts quads and n-gons to triangles on export, and every UV seam and flat-shaded edge adds vertices **[Standard]** ([glTF 2.0 in Blender](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html)). glTF packs roughness and metalness into one image, while Roblox wants separate grayscale maps, so export those maps separately for `SurfaceAppearance`.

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

1. The checklist above passes with numbers recorded for each asset.
2. The imported asset in Studio has scale `1`, sits at the expected pivot, and shows its normal map under the game's lighting.
3. `check_asset_spec` returns clean, or only findings you have decided to accept.
