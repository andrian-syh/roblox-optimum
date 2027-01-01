# Terrain and foliage

Smooth Terrain gives cheap, editable ground and water; meshes give rocks, cliffs, and trees their shape. A natural map uses both and hides where they meet. Streaming and lighting live in [streaming-and-vfx.md](streaming-and-vfx.md) and [lighting-and-atmosphere.md](lighting-and-atmosphere.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference (glTF specification), **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Terrain facts

All **[Roblox]** ([Terrain](https://create.roblox.com/docs/reference/engine/classes/Terrain), [Terrain guide](https://create.roblox.com/docs/parts/terrain)):

- Terrain is a grid of `4x4x4` stud voxels. `ReadVoxels`, `WriteVoxels`, `ReadVoxelChannels`, `WriteVoxelChannels`, and `ReplaceMaterial` take a resolution of `4`, and one region holds at most `4,194,304` voxels.
- A heightmap imports at up to `4096x4096`, one pixel per voxel for full detail.
- `Decoration` turns on animated grass on the Grass material; `GrassLength` runs from `0.1` to `1`, and grass moves less under Reduce Motion.
- Water: `WaterColor`, `WaterTransparency` (`0` to `1`, default `0.3`), `WaterReflectance` (`0` to `1`, default `1`), `WaterWaveSize`, and `WaterWaveSpeed`. Water stays transparent at every quality level.
- `CopyRegion` and `PasteRegion` work with `TerrainRegion` data, which does not replicate between server and client.

## Materials

- `Terrain:SetMaterialColor` and `MaterialColors` recolor a material everywhere in the place **[Roblox]**.
- For a different look in one area, use a custom terrain material in its own slot instead of recoloring the shared one: slots `23` to `63` hold custom materials **[Roblox]** ([Custom terrain materials](https://create.roblox.com/docs/parts/custom-terrain-materials)). Create one with `Terrain:SetMaterialSlot` and paint it with `WriteVoxelChannels` and `SolidMaterialIndex`. `FillBlock`, `ReplaceMaterial`, and `WriteVoxels` cannot, and `ReadVoxels` reports every custom material as `Grass`, so never check your paint with it. A `MaterialService` base material override changes the material across the whole place, Terrain included.
- Expanded Terrain (a `Workspace` setting, off by default, applied after reopening the place) improves storage, streaming, and load times, and the custom material editor needs it **[Roblox]**.
- Voxel Buffers (`ReadBuffer`, `DrawBuffer`) are Early Access **[Beta]**; never ship them.

## Streaming

With a small streaming radius, terrain features thinner than `16` voxels can vanish on the client, so keep thin ridges and bridges as meshes or widen them **[Roblox]** ([Terrain](https://create.roblox.com/docs/parts/terrain)). Thinning terrain is not a memory saving with Expanded Terrain on.

## Joining Terrain and meshes

Roblox documents no technique here; all **[Heuristic]**:

- Grass blades from `Decoration` poke through thin paths. Paint the ground under a path with another material, or raise the path, before you turn `Decoration` off for the whole map.
- Sink mesh rocks and cliffs a little into the terrain so no gap shows from any angle.
- Cover the join with small rocks, grass clumps, or foliage.
- Match the terrain material color to the mesh's dominant albedo, using a custom terrain material for that area if the shared material would change elsewhere.
- Paint terrain material transitions (grass to rock) under the mesh so the color change looks intentional.

## Foliage

- **Wind:** `Workspace.GlobalWind` moves terrain grass, dynamic clouds, `Fire`, `Smoke`, and particles that have `WindAffectsDrag` with `Drag` above `0`. Mesh foliage does not sway on its own **[Roblox]** ([Global wind](https://create.roblox.com/docs/environment/global-wind)); animate leaves in the client only where the player looks closely.
- **Leaves:** use alpha-cut cards with `SurfaceAppearance.AlphaMode = Transparency` and `MeshPart.Transparency = 0` for a hard cutout, which glTF calls `MASK` mode **[Roblox]**, **[Standard]** ([glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)). Keep part `Transparency` at `0` or `1` and avoid stacking semi-transparent layers, which overdraw **[Roblox]** ([Optimize your experience](https://create.roblox.com/docs/tutorials/curriculums/environmental-art/optimize-your-experience)).
- **`DoubleSided`:** only on leaf cards and thin sheets; it renders both faces at extra cost **[Roblox]**.
- **Shadows:** turn off `CastShadow` on foliage at the edges of the play area **[Roblox]**.
- **Opaque clusters vs cards:** stylized trees read well as a few opaque, rounded leaf clusters with no transparency at all; semi-realistic trees need cards. Roblox publishes no cost comparison **[Heuristic]**.
- **Instancing:** build a forest from a few tree meshes reused many times, with the same `MeshContent` and texture so they batch; vary them with scale, rotation, and `SurfaceAppearance.Color` **[Heuristic]**.
- **Streaming:** scattered foliage suits `ModelStreamingMode.Nonatomic`; see [streaming-and-vfx.md](streaming-and-vfx.md).

## Proof

1. Walk the full map edge with a small streaming radius on a low-end device profile and look for missing ridges or floating meshes.
2. Orbit each terrain and mesh join at eye level and from above; no gap or hard color seam should show.
3. Record frame time in MicroProfiler (`Ctrl+F6`) in the densest foliage view with and without the foliage folder.
