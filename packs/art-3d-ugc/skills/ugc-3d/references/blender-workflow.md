# Blender to Roblox 3D workflow

Use `blender-mcp` for interactive scene inspection and validation when connected, or ship standalone `bpy` scripts for repeatable batch exports.

## Scene setup in Blender

- Set Scene Properties `Unit System` to `None` and `Rotation` to `Degrees`. One Blender unit maps directly to one Roblox stud.
- Avoid setting Blender scene unit scale to `0.01`, which introduces viewport clipping and precision artifacts.
- Apply object transforms (`Ctrl+A` for Scale and Rotation) before rigging, cage fitting, or export so exported scale stays `1.0`.
- Keep Blender's Z-up orientation during modeling and convert axes only during FBX export.

## Live workflow with blender-mcp

When a `blender-mcp` server is available:

1. Inspect scene objects, triangle counts, UV layer counts, material slots, and unapplied scales via Blender Python execution before exporting.
2. Verify no mesh exceeds 1 material slot or 1 UV map, and verify accessory meshes sit at or below 4,000 triangles.
3. Check that bone counts per vertex never exceed 4 and that every bone transform is frozen (`scale = (1, 1, 1)`).
4. Export selected objects to `.glb` or `.fbx` into the project's staging export folder, then pass the measured counts and flags to `check_asset_spec`.

## Standalone bpy export script (FBX and glTF 2.0)

Use glTF 2.0 (`.glb` or `.gltf`) when you want zero FBX unit-scale flags, or `.fbx` when you want flat `Model > MeshPart` hierarchies in Studio.

```python
import bpy

def export_roblox_fbx(filepath: str) -> None:
    bpy.ops.export_scene.fbx(
        filepath=filepath,
        use_selection=True,
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_UNITS",
        axis_forward="Z",
        axis_up="Y",
        bake_space_transform=False,
        object_types={"ARMATURE", "MESH", "EMPTY"},
        use_mesh_modifiers=True,
        add_leaf_bones=False,
    )

def export_roblox_glb(filepath: str) -> None:
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_skins=True,
    )
```

## Studio 3D Importer behavior

| Format | Supported features | Resulting Studio hierarchy |
| :--- | :--- | :--- |
| `.fbx` | Multi-object hierarchy, PBR, cages, rigs, animations, vertex color | `MeshPart` placed directly under top `Model` |
| `.gltf` / `.glb` | Multi-object hierarchy, PBR, cages, rigs, animations, vertex color | Nested `Model` inside top `Model`, one `MeshPart` per primitive |
| `.obj` | Single static mesh only | Single `MeshPart`; no rigs, cages, or PBR hierarchy |

- If a glTF node and its mesh share the exact same name, 3D Importer appends `_Node` to avoid collision.
- Enable `Import as Package` in 3D Importer only when the asset is ready to share across places.
- 3D Importer does not deduplicate repeated geometry inside a single export. Export modular parts once and instance them in Studio so `MeshContent` sharing batches draw calls.
