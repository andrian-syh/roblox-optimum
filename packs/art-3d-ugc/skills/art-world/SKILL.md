---
name: art-world
description: "Builds Roblox worlds and everything made of parts in Studio (houses, shops, rooms, obbies, lobbies, tycoon plots), and repairs builds that float, flicker, or fall, with check_build: blockout-first maps against measured character metrics, modular kits on one grid, CSG versus meshes, genre layouts (tycoon, obby, simulator hub, open world, PvP arena), draw call instancing and texture memory, decoration property defaults, Smooth Terrain, water and custom terrain materials, foliage and GlobalWind, LightingStyle, Atmosphere, Sky, Clouds, post-processing, light leaks, StreamingEnabled and SLIM, RenderFidelity, particle, Beam, and Highlight budgets, AnimationConstraint and IKControl rigs, and AudioEmitter/AudioListener spatial audio."
license: MIT
compatibility: "Roblox Studio 750+, StreamingEnabled, SLIM, Expanded Terrain, Avatar Joint Upgrade, Audio API"
metadata:
  version: "2.2.2"
  pack: "art-3d-ugc"
---

# Roblox world building, lighting, effects, and spatial audio

Build maps that guide the player, look like one place, and hold frame rate on the weakest supported device.

Goal order: a build without faults, readable layout from measured metrics, one visual language per area, instancing and streaming efficiency, low shadow and overdraw cost, engine-current rigging and audio.

## Building with parts in Studio

Do this for every build, also a small one. In our runs, nine of twelve builds kept floating or flickering parts that the agent had not seen in its screenshots.

1. Write down footprint, floor height, door and ceiling sizes, and one Model or Folder for the whole build.
2. Compute every position from sizes. Let parts that touch overlap by `0.05` studs, and let trim, frames, signs, and sills stand out from the wall by at least `0.05`, never flush.
3. Call `check_build` with the container, repair each `FIX`, and call it again. Leave a gap that the request asks for, such as the jumps of an obby, and name it in your answer. A `LOOK` line is your decision.
4. Take screenshots from a player's height, from above, and inside, and compare them with the request.

Read [building-in-studio.md](references/building-in-studio.md) for the placing function, cuts, `ProceduralModel`, generators, and what the place does not save. Without `check_build`, read back position and size of every part and compare the gaps yourself.

## Quick budget table

| Domain | Engine fact or target | Check |
| :--- | :--- | :--- |
| Frame time at 60 FPS | `16.67` ms | MicroProfiler on a low-end device profile |
| Mesh | `20,000` triangles; `10,000` advisory target for repeated world meshes | `check_asset_spec` |
| Draw call instancing | Same `MeshContent` plus identical `SurfaceAppearance`; without one, identical `TextureContent`; with neither, identical materials | Render Stats (`Shift+F2`) |
| Local light | `Range` at most `120` studs; shadows off below graphics level `4` | Count shadow-casting lights |
| Terrain | `4` stud voxels; at most `4,194,304` voxels per region call | Walk the map at a small streaming radius |
| `ParticleEmitter` | `400` per second desktop, `100` mobile; `Lifetime` at most `20` s | Lowest and highest graphics level |
| `Highlight` | `255` per client; disabled ones still count | Count active highlights |

## Reference routing

Read only the reference the task needs:

- [building-in-studio.md](references/building-in-studio.md): positions from sizes, the check loop, CSG or mesh, `ProceduralModel`, Roblox generators, and what is saved
- [building.md](references/building.md): order of work, character metrics, composition, genre patterns, modular kits and trim sheets, Packages and pivots, Parts versus CSG versus meshes, instancing and texture memory, decoration defaults, and workspace organization
- [terrain-and-foliage.md](references/terrain-and-foliage.md): Terrain voxels, water, material colors and custom terrain materials, Expanded Terrain, heightmaps, terrain streaming, joining terrain and meshes, and foliage
- [lighting-and-atmosphere.md](references/lighting-and-atmosphere.md): `LightingStyle`, environment scales, `Atmosphere`, `Sky`, `Clouds`, local lights and shadows, light leaks, post-processing, wayfinding with light, and day and night
- [streaming-and-vfx.md](references/streaming-and-vfx.md): `StreamingEnabled` modes, `Model.LevelOfDetail` and SLIM requirements, `RenderFidelity`, and particle, flipbook, Beam, Trail, and Highlight budgets
- [rigging-and-audio.md](references/rigging-and-audio.md): Avatar Joint Upgrade, `AnimationConstraint` offsets, `AnimationController` rigs, `IKControl`, animation publishing, and the modular Audio API

## Workflow

1. **Measure** the place's movement settings and character sizes, then block out the layout and playtest it before any art.
2. **Kit** the repeating pieces on one grid with shared meshes and textures; run `check_asset_spec` on each kit mesh.
3. **Light** with the `LightingStyle` that matches the art style, then add atmosphere, sky, and post-processing once per mood.
4. **Stream** with `ModelStreamingBehavior = Improved`, `Nonatomic` by default, `SLIM` only for models that meet its requirements.
5. **Check** each area with `check_build`.
6. **Prove** each pass with Render Stats and MicroProfiler at the busiest view, on the lowest and highest graphics level.

## Rules

- Keep unspawned assets in `ServerStorage`; everything in `ReplicatedStorage` downloads to every client on join.
- Set collision, streaming, and fidelity properties in Edit; scripts cannot change them at runtime.
- Write procedural joint offsets into `Transform` during `RunService.PreSimulation` (`BindToSimulation` under fixed simulation), and query joints by class instead of assuming `Motor6D`.
- Build new audio with `AudioPlayer`, `AudioEmitter`, `AudioListener`, `AudioFader`, `AudioCompressor`, and `Wire`, never `Sound` or `SoundGroup`.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Model meshes, textures, avatar items, or a style for kit pieces | [ugc-3d](../ugc-3d/SKILL.md) | `skill://roblox-optimum/art-3d-ugc/ugc-3d` |
| Probe `Workspace` streaming or run multi-client tests | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| Write Luau for fixed-step simulation, VFX pooling, or audio controllers | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Profile frame drops, memory leaks, or streamed-out parts | `eng-debug` | `skill://roblox-optimum/engineering/eng-debug` |
