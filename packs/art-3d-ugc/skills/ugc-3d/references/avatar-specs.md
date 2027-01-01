# Avatar items, bodies, and dynamic heads

Avatar assets follow stricter rules than world meshes because they must fit every body, pass automated validation, and sell on the Marketplace. Geometry, collision, and material rules shared with every mesh live in [modeling-and-materials.md](modeling-and-materials.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or established reference, **[Heuristic]** production practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Limits

| Asset | Triangles | Texture | Source |
| :--- | :--- | :--- | :--- |
| Rigid accessory | `4,000` | Marketplace at most `2048x2048`; PBR maps other than color at most `256x256` ([texture budget](https://create.roblox.com/docs/art/modeling/texture-specifications)) | [Rigid accessories](https://create.roblox.com/docs/avatar/rigid-accessories/specifications) **[Roblox]** |
| Layered accessory | `4,000` | Marketplace at most `2048x2048` | [Layered accessories](https://create.roblox.com/docs/avatar/layered-accessories/specifications) **[Roblox]** |
| Body: head | `4,000` | | [Character bodies](https://create.roblox.com/docs/avatar/character-bodies/specifications) **[Roblox]** |
| Body: torso (`UpperTorso` plus `LowerTorso`) | `1,750` | | same |
| Body: each arm (upper, lower, hand) and each leg (upper, lower, foot) | `1,248` | | same |
| Body total | `10,742` | | same |
| Makeup | | Marketplace `1024`; `4096` in experiences | [Makeup](https://create.roblox.com/docs/avatar/makeup/specifications) **[Roblox]** |

`check_asset_spec` checks these with `kind` set to `accessory`, `layered-clothing`, or `body-part` plus `bodyPart`, and `marketplace: true` for the Marketplace texture cap.

## Rigid accessories

- One mesh with at least one attachment named for its slot, such as `HatAttachment`, `HairAttachment`, `FaceFrontAttachment`, `NeckAttachment`, `BodyBackAttachment`, or the shoulder, collar, and waist attachments **[Roblox]**.
- Attachments imported from a DCC are not supported for rigid accessories; the Accessory Fitting Tool creates them **[Roblox]** ([Rigid accessories](https://create.roblox.com/docs/avatar/rigid-accessories/specifications)).
- Each slot has a maximum size per body scale (Classic, Normal, Slender); check the table on the specification page before modeling.

## Layered accessories

- One mesh, skinned to the R15 rig, with an `_InnerCage` and an `_OuterCage` that import as a `WrapLayer` **[Roblox]**. Marketplace layered items need R15. A custom model can wear a layer built for its own cage inside your experience, but that item cannot be sold on Marketplace ([Appearance](https://create.roblox.com/docs/characters/appearance)).
- Start from Roblox's cage templates; never delete cage vertices or edit cage UVs, and keep the inner and outer cages from intersecting **[Roblox]**.

## Character bodies

- Fifteen meshes named `<Part>_Geo` that form six assets (head, torso, two arms, two legs) **[Roblox]**.
- Body parts are fully opaque and fill at least half of their bounding box. The whole body stays between `1.0 x 4.0 x 0.5` and `8 x 10 x 4` studs; the head fits `3x3x3`, the torso `4x4x4`, and each limb `2 x 4.5 x 2` **[Roblox]**.
- An `_OuterCage` on each body mesh imports as a `WrapTarget` so layered clothing can wrap onto it **[Roblox]**. Unlike rigid accessories, character bodies support attachments imported from the DCC.
- The bone hierarchy starts `Root > HumanoidRootNode > LowerTorso`; `Root` and `LowerTorso` sit at the origin, and the body faces `+Z` with `+Y` up **[Roblox]**.

## Dynamic heads

A dynamic head carries a `FaceControls` instance and at least these `17` FACS poses so avatar chat can drive it **[Roblox]** ([Dynamic heads](https://create.roblox.com/docs/avatar/dynamic-heads/specifications)):

`LeftEyeClosed`, `RightEyeClosed`, `EyesLookDown`, `JawDrop`, `Pucker`, `LeftLipCornerPuller`, `RightLipCornerPuller`, `ChinRaiser`, `ChinRaiserUpperLip`, `LeftCheekRaiser`, `RightCheekRaiser`, `LeftInnerBrowRaiser`, `RightInnerBrowRaiser`, `LeftLipCornerDown`, `RightLipCornerDown`, `LeftLowerLipDepressor`, `RightLowerLipDepressor`.

Roblox recommends authoring as many of the remaining base poses as possible, and validation also tests blinks, an open mouth, and happy and sad expressions. Pass the authored pose names as `facsPoses` to `check_asset_spec`.

## Skinning

- At most `4` bone influences per vertex; limit the total and normalize weights in Blender before export **[Roblox]** ([Specifications](https://create.roblox.com/docs/art/modeling/specifications)).
- The root bone sits at `(0, 0, 0)` with no vertex weights, and every bone is frozen at scale `(1, 1, 1)` and rotation `(0, 0, 0)` **[Roblox]**.
- Export one animation track per file **[Roblox]**.

## Importing and fixing

- In the 3D Importer, `Validate UGC Body` opens Avatar Setup, and `Rig Scale` picks Classic (`Default`), Normal (`Rthro`), or Slender (`Rthro Narrow`) proportions **[Roblox]** ([3D Importer](https://create.roblox.com/docs/studio/importer)).
- Avatar Setup can download its result as glTF, so cage or FACS problems can be fixed in the DCC and imported again **[Roblox]**.

## Marketplace state, privacy, and moderation

- A Marketplace item ships with `Material = Plastic`, `Transparency = 0`, a white `VertexColor`, and no scripts or extra parts **[Roblox]**.
- Every image and mesh it references must use `OpenUse` privacy. Switching an asset from `Restricted` to `OpenUse`, or granting another experience access, cannot be undone **[Roblox]**.
- New images and meshes stay invisible to other players until moderation approves them, often within a few hours **[Roblox]** ([Assets](https://create.roblox.com/docs/projects/assets)).
- Reference assets as `rbxassetid://<id>`; `rbxgameasset://` resolves only inside the owning experience and breaks when renamed.
- Make only original work or work you hold the rights to; Marketplace items are reviewed against the Roblox Community Standards and intellectual property rules.

## Proof

1. Run `check_asset_spec` with the measured triangle count, `textureSize`, `bonesPerVertex`, cage flags, and, for a head, `facsPoses`.
2. Import through the 3D Importer with `Validate UGC Body` on for bodies, and clear every Avatar Setup warning.
3. If validation fails, load the Studio MCP skill `rbx-ugc-validation`: it explains the errors and repairs a copy, never uploads, and asks before a visible change **[Roblox]**.
4. Try the item on Classic, Normal, and Slender mannequins and look for clipping at the shoulders, hips, and neck.
