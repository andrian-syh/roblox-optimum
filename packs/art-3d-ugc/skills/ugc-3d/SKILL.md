---
name: ugc-3d
description: "Produces Roblox 3D assets in any style (low-poly, smooth stylized, studs, semi-realistic PBR, toon, neon, voxel): tools, props, pets, characters, buildings, and UGC Marketplace accessories, in Blender or Studio. Covers style recipes and budgets, topology and normals, collision proxies, UVs and texel density, baking OpenGL normal maps, SurfaceAppearance and MaterialVariant, PBR calibration, Blender MCP and bpy export, agent use of Maya, Substance, ZBrush, and Blockbench, AI generators (Meshy, Tripo, Rodin, Roblox generate_mesh) with face caps and licences, mesh measuring and cleanup, the 4,000-triangle accessory cap, layered clothing cages, body part caps, the 17 dynamic head FACS poses, and check_asset_spec."
license: MIT
compatibility: "Blender 4.5 or later (mcp-for-blender, bpy), Substance 3D Painter, Roblox Studio 3D Importer, Avatar Setup"
metadata:
  version: "2.1.5"
  pack: "art-3d-ugc"
allowed-tools: "Read Grep Glob mcp__plugin_roblox-optimum_roblox-optimum__check_asset_spec"
---

# Roblox 3D asset production

Make any 3D asset a Roblox game needs, in the game's chosen style, so it imports cleanly, reads at gameplay distance, stays cheap when copied, and passes Marketplace validation when sold.

Goal order: the engine and Marketplace rules, one consistent style, low draw calls and texture memory, a reproducible export.

## Limits

| Asset | Triangles | Texture | Extra rule |
| :--- | :--- | :--- | :--- |
| Any mesh | `20,000` | `1024` budget per map | Watertight, one material, one UV set |
| Rigid or layered accessory | `4,000` | Marketplace `2048` cap | Slot attachment; layered items need inner and outer cages |
| Body part | Head `4,000`, torso `1,750`, each limb `1,248` | | `_OuterCage` per body mesh |
| Dynamic head | Head cap | | `17` required FACS poses |
| Repeated world mesh | `10,000` target, advisory | `512` for a `10x10` stud prop | Shared mesh and texture so copies batch |

Run `check_asset_spec` with the measured values before import or hand-off. It reads metadata you measure, never geometry, so measure in Blender or Studio first.

## Reference routing

Read only the reference the task needs:

- [asset-styles.md](references/asset-styles.md): the style table (low-poly, smooth stylized, studs, semi-realistic PBR, toon, neon, voxel), per-style recipes in Blender and Studio, starting budgets, notes for tools, accessories, props, pets, characters, and buildings, and keeping many pets cheap
- [modeling-and-materials.md](references/modeling-and-materials.md): geometry rules, normals, collision fidelity and proxies, UVs and texel density, padding, baking, texture method choice, `SurfaceAppearance`, `AlphaMode`, `MaterialVariant`, PBR calibration, Substance Painter presets, texture memory, `EditableMesh`
- [blender-workflow.md](references/blender-workflow.md): scene setup, the pre-export checklist, FBX and glTF export functions, the measuring script, the intake steps for every mesh, the 3D Importer, and Open Cloud model uploads
- [tool-connections.md](references/tool-connections.md): which 3D tool fits a job, connecting to Blender safely, headless Blender, Maya settings, and rules for downloaded files
- [generative-3d.md](references/generative-3d.md): when to generate, Roblox and external AI generators, face caps, spending, and the licence gate
- [avatar-specs.md](references/avatar-specs.md): rigid and layered accessories, character bodies, dynamic heads and FACS, skinning, Avatar Setup, Marketplace state, `OpenUse` privacy, and moderation

## Workflow

1. **Style first.** Read the project's style notes, or propose one style from `asset-styles.md` with its palette and budgets and wait for the user's choice.
2. **Pick the tool.** Use what the project already uses; before generating with AI, pass the licence gate and get the cost approved.
3. **Model** to the style and the limits: watertight, quads where possible, pivot where the asset is placed or held.
4. **Unwrap and texture** with one UV set and the texture method the asset class calls for; bake normal maps in OpenGL tangent space.
5. **Check** with the Blender pre-export checklist, then export with the `bpy` functions.
6. **Take it in** with the intake steps, which end in `check_asset_spec`, a local preview, and an approved import, and compare shading in Studio under the game's lighting.
7. **For Marketplace items**, run Avatar Setup, set every dependency to `OpenUse`, and wait for moderation before public testing.

## Rules

- One style per game, written down before the first asset.
- Import rigged, skinned, and accessory assets through the 3D Importer or Avatar Setup.
- Collision is set in Edit and cannot change at runtime; give complex meshes a simple proxy.
- Every mesh passes the same intake steps, whoever or whatever made it.
- Never upload an asset to probe a limit; uploaded assets cannot be deleted.
- Make only original work or work you hold the rights to.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Place assets in a map, build kits, terrain, lighting, or VFX | [art-world](../art-world/SKILL.md) | `skill://roblox-optimum/art-3d-ugc/art-world` |
| Run Studio MCP imports, packages, or playtest probes | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| Write Luau for tools, accessories, pets, or asset loading | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Make icons, decals, or Marketplace thumbnails | `art-2d` | `skill://roblox-optimum/ui-2d/art-2d` |
