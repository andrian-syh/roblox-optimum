# 3D asset styles and recipes

Any Roblox 3D asset, whether a tool, accessory, prop, pet, character, or building, is made in one visual style, and the style decides its shape language, shading, textures, materials, and lighting. Pick the style once per game, write it down, and build every asset to it. Geometry, UV, and material rules that hold in every style live in [modeling-and-materials.md](modeling-and-materials.md); Blender export lives in [blender-workflow.md](blender-workflow.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference (Blender manual, glTF specification, Adobe PBR guide), **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Hard limits in every style

- At most `20,000` triangles per mesh, watertight geometry, quads where possible, one material and one UV set per mesh **[Roblox]** ([Specifications](https://create.roblox.com/docs/art/modeling/specifications), [Texture specifications](https://create.roblox.com/docs/art/modeling/texture-specifications)).
- Rigid and layered accessories: at most `4,000` triangles; Marketplace textures at most `2048x2048` **[Roblox]** ([Rigid accessories](https://create.roblox.com/docs/avatar/rigid-accessories/specifications)). Avatar rules live in [avatar-specs.md](avatar-specs.md).
- Texture budget `1024x1024` per map for an asset filling a `20x20` stud area, `512` for `10x10`, `256` for `5x5` **[Roblox]**.

Every triangle and texture number in the style table below is a starting budget **[Heuristic]**. Roblox publishes no per-style budget.

## Style table

| Style | Shape language | Shading | Texture | Roblox material | Triangles: prop, tool, pet | Texture | `LightingStyle` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Low-poly flat | Chunky facets, strong silhouette | Flat, every edge sharp | One shared palette image | `SmoothPlastic` with a texture, or vertex color | `100`-`800`, `300`-`1,500`, `500`-`1,500` | `64`-`256`, shared | `Soft` |
| Smooth stylized | Rounded bevels, exaggerated proportions, few large forms | Smooth, sharp only on intended edges, weighted normals | Gradient strip or hand-painted color map with soft baked AO | `SmoothPlastic` with a texture, or `SurfaceAppearance` color map only | `500`-`2,000`, `1,000`-`3,000`, `1,500`-`4,000` | `256`-`512` | `Soft` |
| Studs and classic | Blocks, wedges, cylinders on the stud grid | Flat or faceted | Stud surfaces on Parts, a studs `MaterialVariant`, or studs baked into the color map | `Plastic` | Parts first; mesh `100`-`1,000` | `256` tile | `Soft` |
| Semi-realistic PBR | True proportions, bevels, wear | Weighted normals plus a baked normal map | Color, normal, roughness, and metalness maps | `SurfaceAppearance` (unique) or `MaterialVariant` (tiling) | `2,000`-`8,000`, `3,000`-`10,000`, `4,000`-`10,000` | `512`-`1024` | `Realistic` |
| Cel or toon | Clean shapes, bold outline | Flat color bands | Painted shadow bands; outline from an inverted-hull mesh or `Highlight` | `SmoothPlastic` or color map | As smooth stylized | `256`-`512` | `Soft` |
| Neon sci-fi | Dark hard-surface base, glowing lines | Hard surface | Emissive mask over a dark color map | `SurfaceAppearance` with emissive, or `Neon` Parts | As semi-realistic | `256`-`1024` | `Realistic` |
| Voxel | Cubes on a fixed grid | Flat | Palette | `SmoothPlastic` | Merge coplanar faces before export | `64`-`128` | `Soft` |

`LightingStyle.Realistic` gives the most advanced shadows, and `ShadowSoftness` works only there; `Soft` suits stylized and flat art **[Roblox]** ([Lighting](https://create.roblox.com/docs/environment/lighting)).

## Recipes

### Low-poly flat

- **Blender:** block out the form until its black silhouette says what it is, set Shade Flat, and paint with one shared palette image by scaling each UV island down to a point inside its color swatch, away from swatch edges. Apply transforms and export.
- **Studio:** assemble Parts and wedges with `Color` per part and no textures. Union only small static groups, with `SmoothingAngle = 0`.
- One palette image shared by every asset keeps texture memory flat however many assets the game has **[Heuristic]**.

### Smooth stylized

- **Blender:** block out, bevel or subdivide, then decimate or retopologize to the budget. Use Smooth by Angle, which replaced Auto Smooth in Blender 4.1, with a Weighted Normal modifier for clean highlights ([Weighted Normal](https://docs.blender.org/manual/en/latest/modeling/modifiers/normals/weighted_normal.html) **[Standard]**). Paint the color map or map UVs onto a gradient strip, and multiply a light baked AO into it.
- **Studio:** spheres and cylinders unioned with `SmoothingAngle` between `30` and `70`, on `SmoothPlastic` **[Roblox]** ([Solid modeling](https://create.roblox.com/docs/parts/solid-modeling)).
- Import can change custom normals **[Heuristic]**: import one beveled cube with weighted normals and inspect it in Studio before committing a set.

### Studs and classic

- **Parts:** stud surfaces still render on `Plastic` parts through `TopSurface` and the other surface properties. Roblox removed the Surface tool and deprecated the `*SurfaceInput` properties, not the stud surface **[Roblox]** ([Surface tool API](https://devforum.roblox.com/t/1222218)).
- **Meshes:** a `MeshPart` has no surface types. Use a studs `MaterialVariant` on `Plastic`, a `Texture`, or studs baked into the color map. In Blender, model on a one-unit grid (one unit is one stud on import) and bake the studs into an atlas, because UVs that repeat a tile over a large face leave the `0` to `1` space Roblox asks for **[Heuristic]**.
- **Modeled studs:** a cylinder per stud multiplies triangles across every copy. Model them only on hero assets seen up close **[Heuristic]**.

### Semi-realistic PBR

- **Blender:** model high and low poly, split UVs at every hard edge, bake a tangent-space OpenGL normal map and AO, then author roughness and metalness inside the calibrated ranges in [modeling-and-materials.md](modeling-and-materials.md).
- **Studio:** import with a `SurfaceAppearance` for unique assets; cover large architecture with built-in materials or a `MaterialVariant`, not unique maps.

### Variants in any style

Make one grayscale color map and tint copies with `SurfaceAppearance.Color`, which costs nothing and reuses the map; use `AlphaMode = TintMask` to tint only masked areas **[Roblox]** ([SurfaceAppearance](https://create.roblox.com/docs/art/modeling/surface-appearance)).

## Asset types

| Type | Rules | Practice |
| :--- | :--- | :--- |
| Tool | A `Tool` needs a child part named `Handle` unless `RequiresHandle` is false; `Tool.Grip` positions it in the hand **[Roblox]** ([Tool](https://create.roblox.com/docs/reference/engine/classes/Tool)) | Put the mesh pivot at the grip point, weld other parts to `Handle`, and tune `Grip` by eye in Play **[Heuristic]** |
| Rigid accessory | `4,000` triangles; at least one attachment named for its slot (`HatAttachment`, `FaceFrontAttachment`, `BodyBackAttachment`, and others); attachments imported from a DCC are not supported for rigid accessories **[Roblox]** | Fit with the Accessory Fitting Tool, which creates the attachment |
| Layered accessory | One skinned mesh with inner and outer cages **[Roblox]** | See [avatar-specs.md](avatar-specs.md) |
| Prop | Same mesh limits | Pivot at the bottom center, anchored, `Box` or `Hull` collision, reused mesh and texture so copies batch **[Heuristic]** |
| Pet | Same mesh limits | See the pet section below |
| Character | Body specs by part **[Roblox]** | See [avatar-specs.md](avatar-specs.md) |
| Building | Same mesh limits | Parts or kit meshes on one grid, `MaterialVariant` or a trim sheet, separate collision; see `art-world` `references/building.md` **[Heuristic]** |

## Pets

Pet games show many pets at once, so a pet must read at a glance and stay cheap when twenty follow their owners. Roblox publishes no pet style or budget guidance; everything here is practice **[Heuristic]** unless labeled.

- **Design:** silhouette first, with one exaggerated trait per pet (ears, tail, horn, wings); a large head, small body, and short limbs; two or three flat colors plus an accent; the face as a decal or texture so variants swap expressions without new geometry; one size band and a ground-center pivot for every pet.
- **Budget:** about `500` to `2,000` triangles and a `256` to `512` texture for a pet shown many times at once.
- **Rig:** pick the cheapest rig that shows the motion. A floating or bobbing pet needs none and moves as one mesh. Moving limbs use parts joined by `Motor6D`, animated through `Motor6D.Transform`, never `C0` or `C1` **[Roblox]**. Animate them with an `AnimationController` and `Animator` instead of a `Humanoid`, which costs more **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)). A deforming body uses bones with at most `4` influences per vertex **[Roblox]**, but a skinned mesh that moves in a `Model` without a `Humanoid` keeps rebuilding its render cluster, so prefer jointed parts for a pet shown many times at once **[Heuristic]**. When a pet must be skinned, profile it with and without a `Humanoid`; see `art-world` `references/rigging-and-audio.md`.
- **Many on screen:** create, move, and animate pets on each client while the server only tracks ownership. Write all targets together with `workspace:BulkMoveTo(parts, cframes, Enum.BulkMoveMode.FireCFrameChanged)` once profiling shows movement as a cost **[Roblox]** ([WorldRoot](https://create.roblox.com/docs/reference/engine/classes/WorldRoot)). Let `Animator.PreferLodEnabled` throttle distant animation, and skip procedural offsets while `Animator.EvaluationThrottled` is set **[Roblox]** ([Animator](https://create.roblox.com/docs/reference/engine/classes/Animator)).

## Proof

1. Write the chosen style, palette, and budgets in the project before the first asset, and check each new asset against them.
2. View each asset as a black silhouette at gameplay distance beside an R15 character; it must read in one glance and sit in the game's scale family.
3. Run `check_asset_spec` with the measured triangle count, material count, UV set count, texture size, and normal map convention.
4. Place the target number of copies in a playtest on a low-end device profile and compare frame time in MicroProfiler (`Ctrl+F6`) with and without them.
