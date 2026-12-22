# Streaming, LOD, lighting, and VFX budgets

World performance depends on instancing discipline, streaming boundaries, shadow restraint, and overdraw control.

## Modular kits, instancing, and packages

- **5-stud grid snapping:** align modular pivots to a 5-stud grid with dimensions divisible by the smallest kit unit (such as 5x5 and 15x5 studs). Split large assemblies into named child parts (`UpperTrim`, `LowerTrim`, `Wall`) under a `Model`.
- **Trim sheets:** tile along X or Y only, keep square aspect ratios, avoid unique single-asset details, and pack repeating moldings into rows (6 rows is a clean baseline).
- **Draw-call instancing:** multiple `MeshPart`s batch into one draw call only when `MeshContent` AND `SurfaceAppearance` (or `TextureContent` / base material) are identical. Use Studio `Packages` (`AutoUpdate` via `PackageLink`) so shared props never fork into duplicate asset IDs.
- **Built-in materials vs custom textures:** Roblox built-in materials consume far less memory than custom `SurfaceAppearance` sets; reserve custom PBR sets for focal surfaces.
- **Storage boundary:** clients download everything in `ReplicatedStorage` on join; keep unspawned server assets in `ServerStorage`.

## Streaming and level of detail

`Workspace.StreamingEnabled` is enabled by default for new places, and streaming properties are configured in Studio (non-scriptable at runtime):

| Setting | Guidance |
| :--- | :--- |
| `Workspace.ModelStreamingBehavior` | Set to `Improved` (recommended over `Legacy`) |
| `ModelStreamingMode.Nonatomic` | Default for general props and scattered foliage |
| `ModelStreamingMode.Atomic` | Use for interactive assemblies where client scripts `WaitForChild()` on the root model |
| `ModelStreamingMode.Persistent` | Use rarely for critical landmarks; loads before `Workspace.PersistentLoaded` and never streams out. Never nest `Persistent` inside `Atomic` |
| `Model.LevelOfDetail` = `SLIM` | Static, anchored world models keep lightweight distant silhouettes without full stream-in; the place must be saved to Roblox. `Workspace.EnableSLIMAvatars` is a separate switch for player avatars |

Avoid placing dozens of NPCs or props inside one giant container `Model`, which degrades streaming granularity.

## RenderFidelity and lighting

- **`RenderFidelity` distance bands (`Automatic`):** high detail `< 250` studs, medium `250` to `500` studs, lowest `>= 500` studs. Never leave large environment sets on `RenderFidelity.Precise`.
- **Lighting properties:** `Lighting.Technology` is deprecated; use `Lighting.LightingStyle` (`Soft` or `Realistic`) and `Lighting.PrioritizeLightingQuality` to choose whether lighting fidelity or view distance degrades first.
- **Ambient separation:** `Lighting.Ambient` tints both indoor and outdoor geometry; `OutdoorAmbient` affects outdoors only.
- **Shadow and transparency cost:** keep shadow-casting local lights and small shadow-receiving parts sparse; avoid partial transparency (`0 < Transparency < 1`) on overlapping layers to prevent GPU overdraw.

## VFX particle, beam, trail, and highlight budgets

| Effect type | Limit or behavior | Performance rule |
| :--- | :--- | :--- |
| `ParticleEmitter` | Max 400 particles/sec desktop, **100/sec mobile**; max `Lifetime` 20s | Large rain/snow areas need a grid of emitters; avoid mutating emitter properties every frame |
| Flipbook particles | `2x2`, `4x4`, `8x8`, or `Custom` (`FlipbookSizeX`, `FlipbookSizeY`) layouts, max 30 FPS | Low-memory mobile devices auto-disable flipbooks; ensure base alpha silhouette remains readable |
| Fill-rate & blending | Screen pixel coverage drives GPU cost | Minimize stacked transparent particles; use `LightEmission = 1` for additive glow in dark scenes |
| `Beam` and `Trail` | Quality scales with user Graphics Quality | Always verify look at both lowest and highest Editor Quality Level in Studio |
| `Highlight` | **255 concurrent instances** client-wide | Excess `Highlight` instances are silently ignored; pool or scope highlights to active targets |
