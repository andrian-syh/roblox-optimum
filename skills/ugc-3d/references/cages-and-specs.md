# Geometry, cages, PBR textures, and compliance specs

Every check below prevents Studio 3D Importer rejections, physics overhead, or Marketplace moderation blocks.

## Geometry and topology rules

- **Triangle cap:** 4,000 triangles maximum for rigid and layered Marketplace accessories; 20,000 triangles maximum per general engine mesh.
- **Watertight volume:** close all open border edges, remove non-manifold edges and stray backfaces, and give thin cloth or blades real thickness.
- **Topology:** model with quads where practical and eliminate N-gons before export.

## Reserved importer suffixes and attachments

| Suffix or instance | Studio output | Rules |
| :--- | :--- | :--- |
| `<Mesh>_Att` (Empty) | `Attachment` | Use standard attachment names for accessories (`HatAttachment`, `FaceFrontAttachment`, `LeftShoulderAttachment`) |
| `<Mesh>_OuterCage` | `WrapTarget` | Required on avatar body meshes so layered clothing can wrap onto them |
| `<Mesh>_InnerCage` + `<Mesh>_OuterCage` | `WrapLayer` | Required pair on every layered clothing item |

Never add `_Att`, `_InnerCage`, `_OuterCage`, or `_Node` as studio naming suffixes on normal parts. Never delete or alter template cage vertices or cage UVs; keep inner and outer cages non-intersecting.

## Skinning and rig invariants

- Limit vertex skinning weights to at most 4 bones per vertex (`Limit Total = 4` in Blender Weight Paint).
- Keep the root bone or joint at `(0, 0, 0)` with zero vertex weight influence.
- Freeze all bone transforms at scale `(1, 1, 1)` and rotation `(0, 0, 0)`.
- Layered clothing requires R15 skinning; R6 rigs do not support `WrapLayer`.

## PBR texture budget and channels

- **UV layout:** one UV set per component inside `0:1` space; overlapping UVs are allowed to save texel density. One material per mesh object.
- **Resolution tiers:** follow volume and footprint budgets rather than defaulting to maximum size:
  - 1x1x1 stud detail: `64x64` to `128x128`
  - 5x5 stud / 2x2x2 volume: `256x256` (recommended ceiling for non-albedo maps on rigid accessories)
  - 10x10 stud / 4x4x4 volume: `512x512`
  - 20x20 stud / 8x8x8 full-body character or garment: `1024x1024` (PBR Texture Budget ceiling; Marketplace technical upload limit allows up to `2048x2048` on accessories, though Studio downsamples under memory pressure)
- **Channel formats:**
  - `ColorMap` (Albedo) and `NormalMap`: 24-bit RGB; normal maps must be **OpenGL Tangent Space** (`+Y` green channel).
  - `RoughnessMap`, `MetalnessMap`, and emissive mask: 8-bit single-channel grayscale.
- **Accepted file formats:** `.png`, `.jpg`, `.tga`, `.bmp` (`.gif` accepted by 3D Importer for image import).
- **Precedence:** on `MeshPart`, `SurfaceAppearance` PBR maps override `MaterialVariant` maps; `TextureID` cannot override PBR maps.

## CollisionFidelity selection

| Enum | Use when | Avoid when |
| :--- | :--- | :--- |
| `Box` | Crates, walls, simple dynamic props | Detailed curved entryways |
| `Hull` | Convex rocks, vehicles, dynamic props | Concave interiors or arches |
| `Tunable` | Static concave terrain or props needing `CollisionPrecision` tuning | Simple blocks where `Box` suffices |
| `Default` | General static geometry | Tight hitboxes or high-count dynamic parts |
| `PreciseConvexDecomposition` | Rare static concave collision meshes | Any dynamic or moving assembly |

Never set or reference `Enum.CollisionFidelity.Scalable`; it was removed from Roblox Engine.

## Asset Privacy, moderation, and IP

- **OpenUse requirement:** avatar accessories, clothing, and bodies uploaded to Marketplace require all referenced image and mesh assets to have `OpenUse` privacy.
- **Irreversibility:** switching an asset from `Restricted` to `OpenUse`, or granting experience access to another game, cannot be undone.
- **Moderation delay:** newly uploaded textures and meshes pass automated and human moderation (often several hours) and remain invisible to players in live experiences until approved.
- **Reference URIs:** use `rbxassetid://<numeric-id>` across places; `rbxgameasset://` resolves only inside the owning experience and breaks if renamed.
