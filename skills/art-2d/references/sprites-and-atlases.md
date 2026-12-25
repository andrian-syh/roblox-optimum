# 2D sprites, 9-slice frames, atlases, and flipbooks

Roblox resamples, moderates, and sometimes downscales every uploaded image, so a sprite has to be authored for that pipeline before it reaches a `GuiObject`.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Upload limits

| Fact | Value | Source |
| :--- | :--- | :--- |
| Open Cloud image upload | `.png`, `.jpeg`, `.bmp`, `.tga`; up to `20 MB`; smaller than `8000x8000` px; assets are immutable once created **[Roblox]** | [Assets API usage](https://create.roblox.com/docs/cloud/guides/usage-assets) |
| 3D texture resolution | Imported up to 8K, stored at original quality, served at up to 4K on `MeshPart`, `SurfaceAppearance`, `Texture`, `Decal`, and `MaterialVariant` **[Roblox]** | [4K texture rendering](https://devforum.roblox.com/t/4316229) |
| UI image resolution | `ImageLabel` is not on the 4K list. Community reports say UI images are shrunk to `1024x1024` and that `ImageRectOffset` works in that downscaled space **[Heuristic]** | [DevForum report](https://devforum.roblox.com/t/2779568) |
| Moderation | Images are hidden from other users until moderation approves them, usually within a few hours **[Roblox]** | [Assets](https://create.roblox.com/docs/projects/assets) |
| Power-of-two sizes | Not required; pixelated textures keep non-power-of-two sizes **[Roblox]** | [Textures and decals](https://create.roblox.com/docs/parts/textures-decals) |

Author UI art at the size it displays, and keep a UI atlas at or below `1024x1024` until a test upload proves the cap is gone. Check the stored size in Studio with `AssetService:CreateEditableImageAsync` on an asset you own and read `Size`. Never upload an asset only to probe a limit; uploaded assets cannot be deleted.

## 9-slice frames

Use 9-slice for bordered buttons and panels that stretch without distorting corners **[Roblox]** ([9-slice design](https://create.roblox.com/docs/ui/9-slice)):

- Set `ScaleType = Enum.ScaleType.Slice` on the `ImageLabel` or `ImageButton`. `SliceCenter` stays hidden in Properties until you do.
- Set `SliceCenter = Rect.new(minX, minY, maxX, maxY)` in source-image pixels. Corners never scale, top and bottom edges stretch horizontally, left and right edges stretch vertically, and the center stretches both ways.
- The Studio 9-slice editor shows distances from each edge, which are not the same numbers as `SliceCenter`. Copy the value from Properties, not from the editor handles.
- Scale border thickness with `SliceScale` (default `1.0`). A frame drawn at `@2x` with `SliceCenter = Rect.new(40, 40, 320, 120)` renders at native border weight with `SliceScale = 0.5`.
- Keep rarity frames, glows, and badges as separate 9-slice layers over the item art, so one icon set serves every tier **[Heuristic]**.

## Edges, transparency, and resampling

- **Transparent edges:** Roblox sets fully transparent pixels to black on upload, which draws a dark outline around scaled images **[Roblox]** ([ImageLabel](https://create.roblox.com/docs/reference/engine/classes/ImageLabel)). Spread the edge color `2` to `4` px into the transparent area with the script in [image-intake.md](image-intake.md#measure-and-bleed), then inspect the first uploaded result at the sizes the UI uses before you upload the rest of the set **[Heuristic]**.
- **Pixel art:** set `ResampleMode = Enum.ResamplerMode.Pixelated` and keep the original pixel size; never upscale before upload. Pixelated images are stored uncompressed and cost more memory per pixel **[Roblox]** ([Textures and decals](https://create.roblox.com/docs/parts/textures-decals)).
- **Smooth art:** keep the default resampler for illustrations, icons, and gradients.

## Sprite atlases

- Pack many small icons into one sheet and select a cell with `ImageRectOffset` and `ImageRectSize` (`Vector2`, in pixels). Roblox documents that a sprite sheet loads much faster than many separate images for small GUI icons **[Roblox]** ([ImageLabel](https://create.roblox.com/docs/reference/engine/classes/ImageLabel)).
- Leave a `2` to `4` px transparent gutter between cells, dilated like any edge, so bilinear sampling never pulls a neighbor in **[Heuristic]**.
- This advice is for UI. For 3D surfaces the texture streaming guidance prefers individual textures over atlases **[Roblox]**, so keep the two contexts apart.

## Flipbook sheets

Frame-by-frame UI animation ships as a sprite sheet: equal-sized frames in a grid, stepped by changing `ImageRectOffset` from the client (see `ui-ux-systems` `references/motion.md`). Keep the whole sheet at or below `1024x1024`, leave the same gutter as an atlas, and export pixel-art sheets at their native size for `ResampleMode = Pixelated` **[Heuristic]**.

## Exports from art tools

- Export only what the engine cannot draw: illustrations, textured badges, and icons, at the size they display. Rebuild containers, corners, strokes, shadows, and gradients natively; see [native-drawing.md](native-drawing.md).
- Commands, servers, and limits for Figma, Canva, Adobe, Aseprite, and others are in [tool-connections.md](tool-connections.md). Every export passes [image-intake.md](image-intake.md).
- Keep text out of exported images, except logotypes. Live `TextLabel` text localizes through `AutoLocalize`, follows `PreferredTextSize`, and keeps its contrast adjustable **[Standard]** ([XAG 102](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-102-contrast)).

## Proof

Before calling a sprite set done:

1. Preview every frame at its smallest and largest displayed size in Device Emulator.
2. Look at the frame edges on a light and a dark background for dark outlines.
3. Confirm the 9-slice corners stay crisp when the frame is stretched to `3x` its width.
