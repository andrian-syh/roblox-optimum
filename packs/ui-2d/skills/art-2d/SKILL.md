---
name: art-2d
description: "Produces Roblox 2D art and UI visual language: style choice, shape language, nested corner radii, stroke and elevation tokens, color roles and ramps, icon grids, engine-drawn chrome (UICorner, UIStroke, UIShadow, UIGradient, Path2D), CanvasGroup, ViewportFrame, VideoFrame, and Studio Beta UIBlur limits, UI sprites, 9-slice frames, sprite atlases, item icons, pass and badge icons, experience icons, and thumbnails. Covers SliceCenter and SliceScale, ResampleMode, transparent-edge dilation, ImageRectOffset atlases, Open Cloud 20 MB / 8000 px upload limits, the reported 1024 px UI image cap, 512x512 icons read at 150x150, rbxthumb sizes, and 16:9 1920x1080 thumbnails under 3 MB for Thumbnail Personalization."
license: MIT
compatibility: "Figma, Canva, Roblox Studio 9-Slice Editor, Open Cloud Assets API"
metadata:
  version: "2.1.2"
  pack: "ui-2d"
allowed-tools: "Read Grep Glob"
---

# Roblox 2D art, icons, and thumbnails

Make 2D assets that survive Roblox's upload pipeline, read at the small sizes players actually see, and represent the live build honestly.

Goal order: readable at display size, clean edges and exact slicing, low texture memory, honest store art.

## Specifications

| Asset | Specification | Evidence |
| :--- | :--- | :--- |
| Experience icon | Square, at least `512x512`; check at `150x150`; moderated; one per locale | Roblox |
| Experience thumbnail | `16:9`, ideally `1920x1080`; under `3 MB` and `2` to `5` active for Thumbnail Personalization; up to `10` on the details page | Roblox |
| Pass and badge icon | `512x512`; cropped to a circle | Roblox |
| `rbxthumb` item image | `150x150` or `420x420` only | Roblox |
| Open Cloud image upload | `.png`, `.jpeg`, `.bmp`, `.tga`; up to `20 MB`; smaller than `8000x8000` px | Roblox |
| UI image resolution | Keep at or below `1024x1024`; the cap is a community report, not documented | Heuristic |

## Reference routing

- [visual-language.md](references/visual-language.md): style choice, shape language, nested corner radii, stroke and elevation tokens, color roles and perceptual ramps, rarity colors, and icon grids
- [native-drawing.md](references/native-drawing.md): `UICorner`, `UIStroke`, `UIShadow`, `UIGradient`, and `Path2D` properties and limits, `CanvasGroup`, `ViewportFrame`, `VideoFrame`, `EditableImage`, Studio Beta `UIBlur` and `AnimationPlayer`, and preloading
- [sprites-and-atlases.md](references/sprites-and-atlases.md): upload limits, 9-slice frames, transparent edges, `ResampleMode`, sprite atlases, and Figma or Canva exports
- [icons-and-thumbnails.md](references/icons-and-thumbnails.md): experience icon, thumbnail composition and policy, item icon sets, rarity cues, and ways to produce item icons

## Production rules

1. **Let the engine draw what it can.** Build containers, corners, strokes, shadows, and gradients with `UICorner`, `UIStroke`, `UIShadow`, `UIGradient`, and `StyleSheet` rules. Upload images only for illustrations, icons, and textured frames.
2. **Author for the display size.** Check every asset at the smallest size it appears, in Device Emulator.
3. **Dilate transparent edges, then verify.** Roblox sets fully transparent pixels to black on upload. Dilate edge color before export and inspect the uploaded result on light and dark backgrounds.
4. **Atlas small UI icons.** Address cells with `ImageRectOffset` and `ImageRectSize`, with a `2` to `4` px gutter. Use `ResampleMode = Enum.ResamplerMode.Pixelated` only for pixel art.
5. **Never rely on color alone.** Pair rarity and state colors with a shape, label, or pip count.
6. **Keep store art honest.** Show only what exists in the live build. The official ban on promotional claims covers video thumbnails; apply the same restraint to images.
7. **Never upload to probe a limit.** Uploaded assets cannot be deleted.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Check contrast, touch targets, and safe areas | [ui-ux-design](../ui-ux-design/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-design` |
| Wire `SliceCenter`, `ImageRectOffset`, and `StyleSheet` rules | [ui-ux-systems](../ui-ux-systems/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
| Run Thumbnail Personalization tests and store listing checks | `growth-publishing` | `skill://roblox-optimum/growth-pm/growth-publishing` |
| Render 3D models for item icons or key art | `ugc-3d` | `skill://roblox-optimum/art-3d-ugc/ugc-3d` |
