# Modeling, collision, UVs, baking, and materials

Rules that hold for every Roblox mesh whatever its style: clean geometry, cheap collision, consistent texel density, correct normal maps, and calibrated materials. Style choices live in [asset-styles.md](asset-styles.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference (Blender manual, glTF specification, Adobe PBR guide), **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Geometry

- At most `20,000` triangles and `2,048` studs per side; Studio decimates or shrinks anything larger by itself, so reduce it first **[Roblox]** ([Onboarding for artists](https://create.roblox.com/docs/onboarding/artists)). Watertight, non-zero thickness, quads where possible and no n-gons **[Roblox]** ([Specifications](https://create.roblox.com/docs/art/modeling/specifications)).
- **Scale:** one stud is `28` cm, and the engine converts no units **[Roblox]** ([Units](https://create.roblox.com/docs/physics/units)). Model with Blender's Unit System set to None so one unit imports as one stud.
- **Hard surface:** bevel the edges that catch light and use a Weighted Normal modifier so flat faces stay flat beside the bevels; keep poles away from curved highlights **[Standard]** ([Weighted Normal](https://docs.blender.org/manual/en/latest/modeling/modifiers/normals/weighted_normal.html), [Normals](https://docs.blender.org/manual/en/latest/modeling/meshes/editing/mesh/normals.html)).
- **Organic and deforming:** even quads with at least three edge loops around elbows, knees, and other joints so they bend without collapsing **[Heuristic]**.
- **Normals in Roblox:** a mesh needs tangents for its normal map to show; re-export with tangents if a normal map has no effect **[Roblox]** ([SurfaceAppearance](https://create.roblox.com/docs/art/modeling/surface-appearance)). Import can change custom split normals **[Heuristic]**, so inspect one asset in Studio before committing a set.

## Collision

`CollisionFidelity` has five values: `Default`, `Hull`, `Box`, `PreciseConvexDecomposition`, and `Tunable`, which uses `CollisionPrecision` from `0` (cheaper) to `1` (closer fit) **[Roblox]** ([TriangleMeshPart](https://create.roblox.com/docs/reference/engine/classes/TriangleMeshPart)). Scripts cannot change it at runtime, so set it in Edit.

| Need | Choice |
| :--- | :--- |
| Small or decorative piece | `Box`, or `CanCollide`, `CanTouch`, and `CanQuery` all off |
| Convex prop the player bumps into | `Hull` |
| Concave shape the player must walk inside (arch, bowl) | `PreciseConvexDecomposition` on a static part only |
| Complex visual mesh | Collision off on the mesh plus simple invisible anchored Parts as a proxy **[Heuristic]**, a pattern Roblox's performance guide recommends for complex meshes **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)) |

High `PhysicsParts` memory in the Developer Console points at expensive collision; lower the fidelity first **[Roblox]**.

## UVs and texel density

- One UV set, UVs inside `0` to `1`, overlaps allowed **[Roblox]** ([Texture specifications](https://create.roblox.com/docs/art/modeling/texture-specifications)).
- Roblox's own materials run at `128` px per stud on Parts and `64` px per stud on Terrain; its guidance for plain color maps (`1024` for `20x20` studs) works out near `50` px per stud, and its table for `SurfaceAppearance` maps allows far more: `256` for `2x2x2` studs, `512` for `4x4x4`, and `1024` for `8x8x8` **[Roblox]** ([Texture specifications](https://create.roblox.com/docs/art/modeling/texture-specifications)). Pick one density per game and keep every asset near it, so nothing looks blurrier than its neighbor **[Heuristic]**.
- Split UVs at every hard edge that a normal map covers; a UV split does not need a hard edge **[Heuristic]**.
- Pad islands so filtering never pulls in a neighbor: about `4` px at `256`, `8` px at `512`, `16` px at `1024` **[Heuristic]**. Roblox documents no padding rule.

## Baking

- Bake in Blender with Selected to Active, either through a cage (Cage Extrusion) or a Max Ray Distance; tangent space is the right space for game normal maps, and Margin pads islands for mipmaps **[Standard]** ([Baking](https://docs.blender.org/manual/en/latest/render/cycles/baking.html)). With hard edges, use the cage: a distance alone misses parts of the high poly there.
- Before you bake in code, give every material an Image Texture node with the target image, and make that node both selected and active. A material without one gets nothing **[Standard]**.
- Triangulate the low poly before the bake and export that same triangulation, or shading breaks in an X shape **[Standard]** ([Texture baking](https://wiki.polycount.com/wiki/Texture_Baking), [Toolbag baking](https://marmoset.co/posts/toolbag-baking-tutorial/)). Move stacked UV islands apart while AO is baked.
- Roblox reads tangent-space normal maps in the OpenGL convention (`+Y` up, green not inverted) with a MikkTSpace basis, the same as glTF **[Roblox]** ([SurfaceAppearance](https://create.roblox.com/docs/art/modeling/surface-appearance)), **[Standard]** ([glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)). A DirectX map must have its green channel flipped.
- Multiply a soft AO into the color map for stylized art, and for small or thin details that real-time shadows miss, such as the inside of a hood **[Roblox]** ([Onboarding for artists](https://create.roblox.com/docs/onboarding/artists)). Keep other PBR albedo free of baked lighting **[Standard]** ([Adobe PBR guide](https://www.adobe.com/learn/substance-3d-designer/web/the-pbr-guide-part-2)).

## Choosing a texture method

| Asset | Method | Why |
| :--- | :--- | :--- |
| Hero, held, and character assets | Unique baked maps | Detail only it shows |
| Modular architecture | Trim sheet shared by the kit | One texture set covers many meshes and they batch |
| Large tiling surfaces on Parts and Terrain | `MaterialVariant` | Tiles in studs with no UV work |
| Low-poly sets | Shared palette image | Near-zero texture memory |

All **[Heuristic]**. Trim sheets tile along one axis, hold rows for trims, bevels, and corners, and are owned by `art-world` `references/building.md` for the kit side.

## Materials

### SurfaceAppearance

- Maps: `ColorMap`, `NormalMap`, `RoughnessMap`, `MetalnessMap`, and an emissive mask with `EmissiveStrength` and `EmissiveTint`; metalness workflow only **[Roblox]** ([SurfaceAppearance](https://create.roblox.com/docs/art/modeling/surface-appearance)).
- `AlphaMode`: `Overlay` (default; the alpha reveals `MeshPart.Color`), `Transparency` (cutouts and fades), `TintMask` (alpha sets how much `SurfaceAppearance.Color` tints), and `Opaque` **[Beta]** **[Roblox]**. For hard cutouts such as leaves, use `Transparency` with `MeshPart.Transparency = 0`; for soft edges such as dirty glass or feathers, set it to at least `0.02`.
- `SurfaceAppearance.Color` tints at no performance cost and lets one map serve many variants **[Roblox]**. It multiplies, so a map for tinting should be nearly white and gray.
- Roblox takes separate grayscale roughness and metalness maps; glTF packs them into one texture (roughness in green, metalness in blue) **[Standard]**, so export them separately.

### MaterialVariant

- A `MaterialVariant` in `MaterialService` sets a `BaseMaterial`, `StudsPerTile`, and `MaterialPattern` (`Regular` for ordered surfaces such as bricks and planks, `Organic` for less visible repetition on stone and dirt) **[Roblox]** ([Materials](https://create.roblox.com/docs/parts/materials)).
- Setting it as a base material override changes that material across the whole place, Terrain included **[Roblox]**.

### Calibration

From the Adobe PBR guide **[Standard]**:

- Non-metal albedo stays between about `50` and `240` sRGB (`30` at the tolerant end); no baked lighting beyond the small details named under Baking.
- Metals use a base color of about `180` to `255` sRGB and a metalness of `1`; everything else uses `0`. In-between metalness is for transitions such as dirt on metal, and Roblox also uses it for satin and silk **[Roblox]**.
- Roughness is an artistic choice. Roblox notes that raising roughness by about `0.1` can offset its strong Fresnel response **[Roblox]**.

### Substance 3D Painter

Use the built-in export templates "Roblox (SurfaceAppearance)" (color map with alpha) and "Roblox (MaterialVariant)" (albedo without alpha), with the OpenGL normal map setting **[Standard]** ([Adobe default presets](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/export/output-templates/default-output-templates/default-presets)).

## Texture memory

GPU memory scales with pixel count, not file size: a `1024x1024` map costs four times a `512x512` one, and compressing or removing alpha before upload saves nothing on the GPU **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)). The texture specification page lists both a `4096` upload ceiling and a `1024` maximum for texture maps; budget to `1024` **[Roblox]**.

## Runtime meshes and images

- `EditableMesh` holds at most `60,000` vertices and `20,000` triangles; `EditableImage` is at most `1024x1024` and cannot be resized **[Roblox]** ([EditableMesh](https://create.roblox.com/docs/reference/engine/classes/EditableMesh), [EditableImage](https://create.roblox.com/docs/reference/engine/classes/EditableImage)).
- Both draw from a client memory budget, load only assets the owner can use, and fail in published games unless the experience enables the mesh and image APIs **[Roblox]**. Script-side traps live in `eng-luau` `references/instances.md`.

## Proof

1. `roblox_mesh.py` prints no `FIX` line for the exported file (see [blender-workflow.md](blender-workflow.md#measure-a-mesh)).
2. Import one asset and compare its shading with Blender under the game's `LightingStyle`; look for faceting, inverted bumps, or seams.
3. Read `PhysicsParts` memory in the Developer Console before and after setting collision.
4. Run `check_asset_spec` with `materialCount`, `uvSetCount`, `normalMapConvention`, `alphaMode`, and `textureSize`.
