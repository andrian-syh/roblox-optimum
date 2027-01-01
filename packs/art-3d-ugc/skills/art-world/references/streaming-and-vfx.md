# Streaming, level of detail, and 3D effects

Streaming decides what each client holds in memory, level of detail decides how much of it renders, and effects decide how much the GPU overdraws. Kit, instancing, and texture memory rules live in [building.md](building.md); lighting lives in [lighting-and-atmosphere.md](lighting-and-atmosphere.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Streaming

`Workspace.StreamingEnabled` is on by default for new places, and streaming properties are set in Studio, not by scripts at runtime **[Roblox]** ([Streaming](https://create.roblox.com/docs/workspace/streaming)).

| Setting | Use |
| :--- | :--- |
| `Workspace.ModelStreamingBehavior = Improved` | Recommended over `Legacy` |
| `ModelStreamingMode.Nonatomic` (default) | General props and scattered foliage |
| `ModelStreamingMode.Atomic` | Interactive assemblies that client scripts wait on as a whole |
| `ModelStreamingMode.Persistent` | Rare critical landmarks; loads before `Workspace.PersistentLoaded` and never streams out. Never nest it inside `Atomic` |
| `ModelStreamingMode.PersistentPerPlayer` | A model that stays loaded only for chosen players |

Keep areas in several smaller models instead of one giant container, which streams in and out as one block **[Heuristic]**.

## Level of detail

- **`Model.LevelOfDetail`:** `SLIM` keeps a lightweight distant version of a model; `StreamingMesh` shows a coarse untextured imposter; `Disabled` and `Automatic` show no low-detail mesh. Imposters have no physics, collision, or raycast **[Roblox]** ([Model](https://create.roblox.com/docs/reference/engine/classes/Model)).
- **SLIM requires** `StreamingEnabled`, a place saved to Roblox, Team Create, and a model whose parts are all anchored. It excludes models that use animation or physics, models with a `Humanoid`, and models created or changed at runtime, though a script may move the root model with `PivotTo` or `MoveTo` **[Roblox]** ([SLIM](https://create.roblox.com/docs/workspace/streaming/slim)). SLIM avatars are a separate switch, `Workspace.EnableSLIMAvatars`, for R15 player avatars only.
- **SLIM grouping:** put neighboring models under one `SLIM` model, never far-apart ones, and leave small props out; keep one model under about `64` studs so that it streams in together; thousands of separate `SLIM` models can hurt performance. Copies of one model that differ only in position, rotation, scale, or pivot offset render as one; publish the place again to apply that. SLIM makes new UVs, so a tiling material can shift: use `SurfaceAppearance` on surfaces that matter. The `SLIM` tint modes in Studio show which models have it **[Roblox]** ([SLIM](https://create.roblox.com/docs/workspace/streaming/slim)).
- **`MeshPart.RenderFidelity = Automatic`** (the default) renders full detail under `250` studs, medium from `250` to `500`, and lowest beyond **[Roblox]** ([MeshPart](https://create.roblox.com/docs/reference/engine/classes/MeshPart)). Never leave large environment sets on `Precise`. Where `Workspace.MeshStreamingAndImprovedLods` is on, the engine ignores this property and picks detail itself **[Roblox]** ([staff post](https://devforum.roblox.com/t/4601232)).

## Effect budgets

| Effect | Limit or behavior | Rule |
| :--- | :--- | :--- |
| `ParticleEmitter` | At most `400` particles per second on desktop and `100` on mobile; `Lifetime` at most `20` s **[Roblox]** | Cover large rain or snow areas with a grid of emitters; never change emitter properties every frame. Cost follows the screen area the particles cover, and `Rate` drops with the graphics level, so judge both ends |
| Flipbook particles | `2x2`, `4x4`, `8x8`, or custom layouts, at most `30` FPS; turned off on low-memory devices **[Roblox]** | Keep the first frame readable as a fallback, with padding around each frame |
| Transparent overdraw | Cost grows with screen coverage | Avoid stacked transparent particles and parts; use `LightEmission = 1` for additive glow in dark scenes |
| `Beam` and `Trail` | Beams keep their segment count at every quality level; other visuals can change with quality **[Roblox]** ([Design for performance](https://create.roblox.com/docs/performance-optimization/design)) | Check the look at the lowest and highest graphics level |
| `Highlight` | `255` on a client; disabled highlights still take a slot; the first one carries most of the cost, up to `1` ms of GPU time on mobile **[Roblox]** ([Highlighting](https://create.roblox.com/docs/effects/highlighting)) | Delete highlights you no longer show, and scope them to active targets |

## Quality levels

Roblox lowers detail on weaker devices on its own, and draw distance stays at least `500` studs at the lowest level. Do not script visuals from `UserGameSettings.SavedQualityLevel` **[Roblox]** ([Design for performance](https://create.roblox.com/docs/performance-optimization/design)).

## Proof

1. Join with a small streaming radius and the memory of a low-end device (Device Simulator, memory `Mode` on, off by default) and walk the whole map; nothing a script waits on may arrive incomplete.
2. Confirm every `SLIM` model meets the requirements above with a read-back that lists only the ones that break them.
3. In the heaviest effect moment, record frame time in MicroProfiler (`Ctrl+F6`) at the lowest and highest graphics level. `Id_Transparent` shows overdraw and `Scene/Shadows` shadow cost **[Roblox]** ([Tag table](https://create.roblox.com/docs/performance-optimization/microprofiler/tag-table)). Studio shows the trend only; a phone gives the number.
