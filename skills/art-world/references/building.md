# Building maps that look tidy and run cheaply

A map stays readable and fast when it is planned in gray boxes against measured character metrics, built from a small snapped kit, and measured before and after each art pass. This page owns the kit, instancing, texture memory, and decoration rules for the pack. How to place parts with code and check them lives in [building-in-studio.md](building-in-studio.md), terrain in [terrain-and-foliage.md](terrain-and-foliage.md), lighting in [lighting-and-atmosphere.md](lighting-and-atmosphere.md), and streaming and effects in [streaming-and-vfx.md](streaming-and-vfx.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference (The Level Design Book, GDC talks), **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Order of work

1. **Metrics.** Read the place's `StarterPlayer` movement settings and measure the real jump height, jump distance, and character height in a playtest before sizing anything.
2. **Blockout.** Build the layout from plain parts in one neutral color and playtest the route, jumps, and sightlines. A blockout is cheap to change and exposes flow problems early **[Standard]** ([Blockout](https://book.leveldesignbook.com/process/blockout)).
3. **Kit.** Model the repeating pieces once, on one grid, and replace blockout parts with them.
4. **Landmarks.** Add a few unique pieces that give each area an identity and a direction to walk toward **[Standard]** ([Environment art](https://book.leveldesignbook.com/process/env-art)).
5. **Dressing, lighting, and effects.** Add props, foliage, light, and effects last, measuring after each pass.

## Metrics

- Engine defaults: `WalkSpeed` `16`; `JumpPower` `50` when `UseJumpPower` is on, otherwise `JumpHeight` `7.2`; `MaxSlopeAngle` `89`, so nearly any slope is climbable **[Roblox]** ([StarterPlayer](https://create.roblox.com/docs/reference/engine/classes/StarterPlayer)). A place can change all of them, so read its values.
- With `JumpPower` `50` and default gravity `196.2`, the jump peaks near `6.4` studs, not `7.2` **[Heuristic]** (computed). Size gaps and ledges below the measured maximum.
- One stud is `28` cm **[Roblox]** ([Units](https://create.roblox.com/docs/physics/units)). Avatars range from about `4.75` studs (Classic) to `6.5` (Normal), so size doors and ceilings for the tallest scale the game allows **[Roblox]** ([Rigid accessories](https://create.roblox.com/docs/avatar/rigid-accessories/specifications)).
- Pathfinding agents default to radius `2` and height `5`; tall avatars and NPCs need wider and taller routes **[Roblox]** ([Pathfinding](https://create.roblox.com/docs/characters/pathfinding)).
- Roblox's greybox sample makes doorways and hallways at least `10` studs wide and walls at least `10` studs tall. That is the sample's choice, not a platform rule **[Roblox]** ([Greybox your environment](https://create.roblox.com/docs/tutorials/curriculums/environmental-art/greybox-your-environment)).
- A hallway should be at least twice the player's width, and a third-person camera needs more room than first person **[Standard]** ([Metrics](https://book.leveldesignbook.com/process/blockout/metrics)).

## Composition

- Lead the player with height, density, shape contrast, and light; a sightline is an open view toward a goal, and it invites rather than forces **[Standard]** ([Composition](https://book.leveldesignbook.com/process/blockout/massing/composition)).
- Start floor plans big and mostly on the grid with right-angle corners, and name each area and landmark **[Standard]** ([Layout](https://book.leveldesignbook.com/process/layout)).
- Group vertical play into a few floor planes, usually no more than three per area **[Standard]** ([Verticality](https://book.leveldesignbook.com/process/layout/flow/verticality)).
- Keep one light direction and one color mood per area, and give each team or area a signature color near its landmarks **[Roblox]** ([Construct your world](https://create.roblox.com/docs/tutorials/curriculums/environmental-art/construct-your-world)).

## Patterns by genre

Roblox publishes no per-genre numbers; these are starting points **[Heuristic]**:

| Genre | Layout | Streaming and organization |
| :--- | :--- | :--- |
| Tycoon | One plot per player around a shared center | Each plot one model, the unit that streams and resets |
| Obby | A linear course of stages with checkpoints; jumps sized under the measured maximum | One model per stage; checkpoint `SpawnLocation`s in order |
| Simulator or hub | A central landmark with shops and portals visible from spawn | Hub persistent or near spawn; zones as separate models |
| RPG or open world | Districts with distinct silhouettes joined by roads | Terrain plus `SLIM` for distant static models |
| PvP arena | Three lanes, three or four chokepoints, never all covered from one point; at least two exits per spawn room; spawns at opposite ends **[Standard]**, **[Roblox]** ([Combat balance](https://book.leveldesignbook.com/process/combat/balance), [Greybox](https://create.roblox.com/docs/tutorials/curriculums/environmental-art/greybox-your-environment)) | Compact, so streaming rarely matters; keep it flat where aim is competitive |

A `SpawnLocation` gives a `10` second force field by default (`Duration`, `0` for none) **[Roblox]** ([SpawnLocation](https://create.roblox.com/docs/reference/engine/classes/SpawnLocation)).

## Modular kit

- Roblox's sample kit snaps in `5` stud increments, keeps every piece at least `5` studs tall and wide, makes each piece's largest size divisible by the smallest, and places pivots consistently, for example at the front lower corner **[Roblox]** ([Develop polished assets](https://create.roblox.com/docs/tutorials/curriculums/environmental-art/develop-polished-assets)). The step is free, as long as the whole kit uses one: other Roblox samples use `7.5` studs with `45` degree turns ([Modular environments](https://create.roblox.com/docs/tutorials/use-case-tutorials/modeling/assemble-modular-environments)) and `16` studs for most of a set ([Beyond the Dark](https://create.roblox.com/docs/resources/beyond-the-dark/building-architecture)) **[Roblox]**.
- **Prove the kit before you decorate it.** Build each piece almost without detail, join the pieces into a loop of rooms that closes on itself, and repair the piece where a gap or an overlap shows. Make variants after that **[Standard]** ([Burgess, GDC 2013](http://blog.joelburgess.com/2013/04/skyrims-modular-level-design-gdc-2013.html)).
- Players notice repeated props before repeated walls, so vary the props first, with rotation, scale, and color **[Standard]** (same talk).
- Name child parts by role (`Wall`, `UpperTrim`, `LowerTrim`) under one `Model` per piece **[Heuristic]**.
- **Trim sheets:** one texture with rows for moldings, bevels, and corner strips that tile along one axis, shared by the whole kit through one `SurfaceAppearance` per material set **[Roblox]** ([Assemble an asset library](https://create.roblox.com/docs/tutorials/curriculums/environmental-art/assemble-an-asset-library)).
- Publish repeated pieces as Packages. `PackageLink.AutoUpdate` keeps copies current; moving or deleting the `PackageLink` breaks the link, a changed copy stops updating until you publish or revert the change, a `ProceduralModel` cannot become a Package, and package ownership cannot be transferred **[Roblox]** ([Packages](https://create.roblox.com/docs/projects/assets/packages)).
- Set pivots with the Pivot tools; `Model.WorldPivot` applies when no `PrimaryPart` is set **[Roblox]** ([Pivot tools](https://create.roblox.com/docs/studio/pivot-tools)).

## Parts, CSG, or meshes

| Use | When |
| :--- | :--- |
| Parts | Blockout, stud and classic styles, and simple kit pieces |
| CSG unions | Small static shapes made in Studio, such as an arch or a window cut |
| Meshes from a DCC | Anything detailed, curved, repeated many times, or animated |

- `GeometryService:UnionAsync`, `SubtractAsync`, and `IntersectAsync` replace the older `BasePart` methods. They return an array of unparented results (split apart by default) in the main part's space, so wrap them in `pcall` and parent the results yourself **[Roblox]** ([GeometryService](https://create.roblox.com/docs/reference/engine/classes/GeometryService), [Solid modeling](https://create.roblox.com/docs/parts/solid-modeling)).
- A CSG result above `20,000` triangles is simplified to that count or fails. `SmoothingAngle` between `30` and `70` smooths curved unions and does nothing across different colors or materials; `UsePartColor` off keeps each face's color **[Roblox]**.
- CSG on meshes, sweeps, and fragments work in published games, but any `MeshPart` they make is not saved with the place, and an input that holds a `MeshPart` always gives one. Use them at runtime only, never to author a map **[Roblox]** ([staff post](https://devforum.roblox.com/t/4515374)).
- Prefer a mesh to a large or deeply nested union: unions add triangles and keep their own collision geometry, and one mesh reused many times batches where unions do not **[Heuristic]**.
- `BasePart.Size` runs from `0.001` to `2048` studs per axis **[Roblox]** ([BasePart](https://create.roblox.com/docs/reference/engine/classes/BasePart)).
- Never leave two faces on the same plane, which flicker (z-fighting); offset them at least `0.01` studs **[Roblox]** ([SLIM](https://create.roblox.com/docs/workspace/streaming/slim)). Snap to the grid so pieces meet without gaps.

## Instancing and texture memory

Meshes with the same `MeshContent` draw in one call when their `SurfaceAppearance` objects are identical; without one, when their `TextureContent` is identical; and with neither, when their materials are identical **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)). Decals, textures, and particles do not batch well. The docs do not say whether a different `Color` or `Transparency` splits a batch, so check Render Stats (`Shift+F2`) before relying on either.

- Upload each mesh once and duplicate it in Studio. The 3D Importer does not de-duplicate, so importing a whole map at once creates separate assets for identical meshes and breaks instancing **[Roblox]**.
- Recolor pieces with `SurfaceAppearance.Color`, a multiplier that costs nothing and reuses one color map **[Roblox]** ([SurfaceAppearance](https://create.roblox.com/docs/art/modeling/surface-appearance)).
- Prefer built-in materials and `MaterialVariant` for tiling surfaces; save unique `SurfaceAppearance` sets for focal assets.
- Texture memory scales with pixel count, not file size: a `1024x1024` map costs four times a `512x512` one **[Roblox]**. For a plain color map, Roblox sizes by area: `256` for `5x5` studs, `512` for `10x10`, `1024` for `20x20` ([Texture specifications](https://create.roblox.com/docs/art/modeling/texture-specifications)).
- Textures stream in at the resolution a view needs, and one detailed region loads a whole atlas. Share an atlas or trim sheet between things that are seen together, and keep texel density even **[Roblox]** ([Textures and decals](https://create.roblox.com/docs/parts/textures-decals)).

## Decoration defaults

For anchored decoration the player never touches **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)):

| Property | Value | Why |
| :--- | :--- | :--- |
| `Anchored` | `true` | No physics simulation |
| `CanCollide`, `CanTouch`, `CanQuery` | `false` where gameplay does not need them | Removes collision, touch, and raycast work |
| `CollisionFidelity` | `Box` or `Hull`, also with collisions off; `Tunable` with a low `CollisionPrecision` where the shape matters | The collision shape stays in memory even when nothing collides; set in Edit, scripts cannot change it at runtime |
| `CastShadow` | `false` on small or distant pieces | Fewer shadow draws |
| `RenderFidelity` | `Automatic` | Lower detail with distance; ignored with the new mesh streaming (see `streaming-and-vfx.md`) |
| `DoubleSided` | Only on foliage cards and thin sheets | Renders both faces at extra cost |

## Workspace organization

- Group by area, then by kind: `Workspace.Map.<Area>.Structure`, `.Props`, `.Foliage`, `.Lights`. Keep gameplay objects (spawns, triggers, interactables) in their own folders so scripts never search art **[Heuristic]**.
- Keep unspawned assets in `ServerStorage`; everything in `ReplicatedStorage` downloads to every client on join **[Roblox]**.

## Proof

1. Before and after each pass, stand at the busiest view and record draw calls and triangles, from Render Stats (`Shift+F2`) or in code from `Stats.SceneDrawcallCount` and `Stats.SceneTriangleCount` ([Stats](https://create.roblox.com/docs/reference/engine/classes/Stats)). A device profile in Studio copies graphics quality and memory, not speed, so take frame time on a real phone. Scene Analysis in the Performance Summary breaks triangles and draw calls down by source **[Roblox]**.
2. Run `check_build` on each area, and confirm the defaults above with a read-back that lists only the parts that break them.
3. Walk the route in a playtest with the art in place and confirm landmarks and the next goal are visible from each area's entrance.
