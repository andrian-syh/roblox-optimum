---
name: ugc-3d
description: "Produces 3D props and UGC Marketplace accessories in Blender and Roblox Studio. Covers blender-mcp live workflows, standalone bpy export scripts, FBX and glTF 2.0 scale (1 unit = 1 stud), the 4,000-triangle accessory cap, WrapTarget and WrapLayer cages, attachment rigging, PBR budgets (<= 1024 px), CollisionFidelity, IP compliance, and check_asset_spec validation."
license: MIT
compatibility: "Blender 3.x/4.x (blender-mcp, bpy), Roblox Studio 3D Importer, Avatar Setup"
metadata:
  version: "2.1.1"
  pack: "art-3d-ugc"
allowed-tools: "Read Grep Glob mcp__plugin_roblox-optimum_roblox-optimum__check_asset_spec"
---

# Roblox 3D and UGC accessory production

Build compliant 3D props, rigid accessories, and layered clothing across Blender and Roblox Studio without import rejections or moderation failures.

Goal order: geometry and policy compliance, exact stud scale and orientation, minimal draw calls and texture memory, reproducible export.

## Hard specifications and caps

| Asset type | Triangle cap | Max PBR texture | Required rigging or cages |
| :--- | :--- | :--- | :--- |
| Rigid accessory | 4,000 | 1024x1024 (256x256 non-albedo recommended) | Named `Attachment` (`_Att`) |
| Layered clothing | 4,000 | 1024x1024 | Paired `_InnerCage` + `_OuterCage` (`WrapLayer`), R15 skinning |
| General prop or environment mesh | 20,000 engine max (10,000 target budget) | 512x512 (props) to 1024x1024 (20x20 stud) | Optional `WrapTarget` (`_OuterCage`) on avatar bodies |

Run the `check_asset_spec` MCP tool before Studio upload or hand-off to catch triangle overflows, unapplied scale, missing cages, removed `CollisionFidelity.Scalable`, or malformed `rbxassetid://` URIs.

## Reference routing

Read only the reference matching the task:

- [blender-workflow.md](references/blender-workflow.md): `blender-mcp` live session steps, standalone `bpy` FBX/glTF 2.0 export scripts, axis conversion, and Studio 3D Importer differences
- [cages-and-specs.md](references/cages-and-specs.md): watertight topology, `_Att`/`_InnerCage`/`_OuterCage` suffixes, 4-bone skinning caps, PBR channel packing, `CollisionFidelity`, Asset Privacy (`OpenUse`), and moderation rules

## Production workflow

1. Set Blender scene `Unit System` to `None` and `Rotation` to `Degrees` so `1 Blender unit = 1 stud`.
2. Model watertight, volume-bearing, quad-dominant geometry within the triangle budget (4,000 for accessories, 20,000 engine limit for world meshes).
3. Unwrap a single UV map in the `0:1` space with one material per mesh; bake PBR maps in OpenGL Tangent Space (Normal + Albedo 24-bit RGB; Roughness, Metalness, Emissive 8-bit grayscale).
4. Add Studio importer suffixes (`_Att`, `_InnerCage`, `_OuterCage`) and freeze all bone transforms at scale `(1, 1, 1)` and rotation `(0, 0, 0)` with root bone at `(0, 0, 0)` unweighted.
5. Export via `blender-mcp` or a deterministic `bpy` script (`.gltf`/`.glb` for native scale, or `.fbx` with `FBX Unit Scale`, `Z Forward`, `Y Up`, and `Limit to Selected Objects`).
6. Validate metadata with `check_asset_spec`, preview in Studio 3D Importer and Avatar Setup, confirm dependencies are `OpenUse` for Marketplace uploads, and wait for asset moderation before public testing.

## Creator Store and Marketplace compliance

- Marketplace avatar uploads require original rights or documented license; Community Standards violations apply regardless of original creator status.
- All dependency meshes and textures for avatar items must use `OpenUse` privacy (irreversible once set).
- Never rely on `AssetManager` bulk upload for rigged, skinned, or accessory assets; route them through 3D Importer or Avatar Setup.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Place meshes in world, streaming LODs, lighting, or VFX | [art-world](../art-world/SKILL.md) | `skill://roblox-optimum/art-3d-ugc/art-world` |
| Run Studio MCP imports, packages, or playtest probes | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| Write Luau accessory attachment or asset loader code | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Create 2D UI icons, decals, or Marketplace thumbnails | `art-2d` | `skill://roblox-optimum/ui-2d/art-2d` |
