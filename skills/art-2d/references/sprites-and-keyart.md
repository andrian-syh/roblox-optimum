# 2D sprites, 9-slice, Figma exports, and key art

Follow Roblox's image ingestion rules so uploaded PNGs scale cleanly without black halos, blurry pixels, or moderation rejections.

## 9-slice configuration (`SliceCenter` and `SliceScale`)

Use 9-slice for bordered buttons and panels that stretch without distorting corners:

- Set `ImageLabel.ScaleType` or `ImageButton.ScaleType = Enum.ScaleType.Slice`.
- Configure `SliceCenter` (`Rect.new(minX, minY, maxX, maxY)`) in Studio Properties or 9-Slice Editor (`SliceCenter` is hidden unless `ScaleType = Slice`). Corners remain unscaled, top/bottom edges stretch horizontally, left/right stretch vertically, and the center stretches both ways.
- Scale border thickness across resolutions with `SliceScale` (default `1.0`; for example `SliceCenter = Rect.new(40, 40, 320, 120)` with `SliceScale = 0.5`).

## Alpha-bleed prevention and ResampleMode

- **Alpha bleed (black halo fix):** on upload, Roblox zeros RGB color values on `alpha = 0` pixels to black (`#000000`). Bilinear interpolation at scaled edges samples neighboring transparent black pixels, creating dark outlines. Always dilate foreground RGB colors 2 to 4 pixels outward into transparent regions (via Photoshop/GIMP/PixelFix) before uploading `.png` files.
- **Pixel art vs smooth art:** set `ImageLabel.ResampleMode = Enum.ResamplerMode.Pixelated` for crisp nearest-neighbor pixel art; leave default resampling for smooth illustrations and icons.

## Sprite atlases and Open Cloud limits

- **Atlas addressing:** Roblox does not require power-of-two image dimensions. Pack cohesive UI icons into one texture atlas and select frames via `ImageRectOffset` (`Vector2`) and `ImageRectSize` (`Vector2`), leaving `2-4` px transparent gutter (alpha-bled) between cells so bilinear sampling never bleeds adjacent sprites.
- **Resolution and Open Cloud caps:** keep UI panels at or below `512x512` and small HUD icons under `256x256` to avoid automatic engine downsampling on memory-constrained devices. Open Cloud Create Asset accepts `.png`, `.jpeg`, `.bmp`, and `.tga` up to `20 MB` and strictly under `8000x8000` pixels; uploaded image assets are immutable and enter moderation before appearing in live experiences.

## Figma and Canva export workflow

- Roblox provides no official Figma plugin. Third-party exporters (`RoImport`, `UILint v2`, `FigBloxUI`) map Figma auto-layout and shapes to `UIListLayout`, `UICorner`, `UIGradient`, and `UIStroke`, while flattening unsupported blur/drop-shadow effects to `.png` uploads (requiring an Open Cloud API key for auto-upload).
- **Clean export rule:** export only non-geometric illustrations, icons, and textured badges as `.png` (`@2x` or target resolution `<= 512` px). Rebuild containers, rounded corners, strokes, and linear gradients natively using `StyleSheet` rules in `ui-ux-systems`.
- **No baked UI text:** keep text out of exported Figma/Canva images (except logos) so `AutoLocalize` can translate strings and `Color3` contrast stays adjustable.

## Experience icons, passes, badges, and high-CTR thumbnails

- **Experience icon (`>= 512x512`):** must stay legible when shrunk to `150x150` on mobile Home rows. Use one clear foreground subject, strong figure-ground separation, and zero tiny captions.
- **Pass & badge icons (`512x512`):** design inside a centered circular mask (`~10%` outer margin) because Roblox crops pass/badge thumbnails into circles across profile and catalog views.
- **High-CTR / high-QPTR thumbnails (`16:9`, `1920x1080`, `< 3 MB`):**
  - Thumbnail Personalization optimizes for **Qualified Play-Through Rate (QPTR)**, not raw clicks. Clickbait that causes 60-second bounces loses impressions.
  - Use one focal action pose or landmark, genre-matched color mood, clear depth separation, and minimal or zero overlay text.
  - Keep focal subjects and labels clear of the bottom band where Roblox renders player count and title metadata.
  - Never include fake discounts, "Free UGC!", "Robux!", off-platform branding, or assets absent from the live build.
