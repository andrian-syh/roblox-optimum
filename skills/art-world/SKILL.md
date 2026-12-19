---
name: art-world
description: "Configures Roblox world environments, streaming LODs, lighting, skeletal animation constraints, IK rigging, VFX particle budgets, and spatial audio graphs. Covers modular 5-stud kits, StreamingEnabled and SLIM, LightingStyle, AnimationConstraint and IKControl, ParticleEmitter mobile caps (100/s), the 255 Highlight limit, and AudioEmitter/AudioListener wiring."
license: MIT
compatibility: "Roblox Studio 750+, StreamingEnabled, SLIM, Avatar Joint Upgrade, Audio API"
metadata:
  version: "2.1.0"
  pack: "art-3d-ugc"
allowed-tools: "Read Grep Glob mcp__plugin_roblox-optimum_roblox-optimum__check_asset_spec"
---

# World environment, animation, VFX, and spatial audio

Keep world environments, character rigs, particle effects, and 3D audio graphs inside mobile frame budgets (16.67 ms at 60 FPS) while preserving visual readability.

Goal order: instancing and streaming efficiency, low overdraw and shadow cost, engine-current rigging and audio APIs, verified quality scaling.

## Quick budget table

| Domain | Hard engine cap or target | Verification check |
| :--- | :--- | :--- |
| Frame time (60 FPS) | 16.67 ms total budget | MicroProfiler / low-end mobile test |
| `ParticleEmitter` rate | 400/sec desktop, 100/sec mobile, 20s max `Lifetime` | Test at lowest and highest Editor Quality Level |
| `Highlight` instances | 255 concurrent client limit (excess silently dropped) | Count active highlights across zones |
| Flipbook VFX | `2x2`, `4x4`, `8x8` up to 30 FPS (auto-disabled on low memory) | Verify readable fallback when disabled |
| 3D audio chain | 6 objects: `AudioPlayer`, `AudioEmitter`, `AudioListener`, `AudioDeviceOutput`, 2 `Wire`s | Probe attenuation curve and `AudioInteractionGroup` |
| Draw call instancing | Identical `MeshContent` + identical `SurfaceAppearance` (or `TextureContent`/material) | Audit unique asset count and `Packages` |

## Reference routing

Read only the reference matching the task:

- [streaming-lighting-vfx.md](references/streaming-lighting-vfx.md): modular 5-stud kits, instancing, `RenderFidelity` bands, `StreamingEnabled`/`SLIM`, `LightingStyle`, shadow cost, and particle/beam/highlight overdraw budgets
- [rigging-and-audio.md](references/rigging-and-audio.md): `AnimationConstraint` Avatar Joint Upgrade, `IKControl`, `AnimationController`/`Animator`, Curve Editor, and modular `AudioEmitter`/`AudioListener`/`Wire` spatial audio

## Core production rules

1. Build environments from reusable modular kits aligned to a 5-stud grid and shared `MeshContent` + `SurfaceAppearance` so the renderer batches draw calls. Store server-only assets in `ServerStorage`, never `ReplicatedStorage`.
2. Configure `Workspace.StreamingEnabled`, `ModelStreamingBehavior = Improved`, and `Model.LevelOfDetail = SLIM` in Studio; keep `Persistent` models rare and never nest `Persistent` inside `Atomic`.
3. Replace deprecated `Lighting.Technology` references with `LightingStyle` (`Soft` or `Realistic`) and `PrioritizeLightingQuality`; keep shadow-casting lights and partial transparency (`0 < Transparency < 1`) minimal.
4. For R15 procedural offsets, write `AnimationConstraint.Transform` inside `RunService:BindToSimulation()` and query joints by class rather than assuming `Motor6D`.
5. Build all new 2D/3D audio with `AudioPlayer`, `AudioEmitter`, `AudioListener`, `AudioFader`, `AudioCompressor`, and `Wire` instead of `SoundGroup` or `Sound`.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Author Blender meshes, cages, or UGC textures | [ugc-3d](../ugc-3d/SKILL.md) | `skill://roblox-optimum/art-3d-ugc/ugc-3d` |
| Probe `Workspace` streaming or run multi-client tests | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| Write Luau `BindToSimulation`, VFX pooling, or audio controllers | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Profile frame drops, memory leaks, or streamed-out parts | `eng-debug` | `skill://roblox-optimum/engineering/eng-debug` |
