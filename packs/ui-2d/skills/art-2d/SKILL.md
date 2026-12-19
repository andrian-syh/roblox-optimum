---
name: art-2d
description: "Produces 2D UI sprites, 9-slice frames, badges, pass icons, Figma/Canva exports, and high-CTR Roblox thumbnails. Covers SliceCenter and SliceScale, ResampleMode (Pixelated vs default), alpha-bleed edge dilation, sprite atlases (ImageRectOffset/ImageRectSize), Open Cloud 20 MB / 8000 px limits, 512x512 icon legibility at 150x150, and 16:9 thumbnail composition for QPTR."
license: MIT
compatibility: "Figma, Canva, Roblox Studio 9-Slice Editor, Open Cloud Assets API"
metadata:
  version: "2.1.0"
  pack: "ui-2d"
allowed-tools: "Read Grep Glob"
---

# Roblox 2D art, sprites, and high-CTR thumbnails

Produce crisp 2D UI assets, sprite sheets, and discovery art that survive Roblox's texture upload pipeline, downsampling, and thumbnail moderation.

Goal order: clean alpha edges and exact slicing, minimal texture memory, authentic high-QPTR thumbnail composition, moderation compliance.

## Asset format and size budgets

| Asset | Dimensions & ratio | Notes |
| :--- | :--- | :--- |
| Experience Icon | Square, `>= 512x512` (readable at `150x150`) | One per locale; moderated; bold silhouette |
| Experience Thumbnail | `16:9` (`1920x1080` ideal, `< 3 MB` for Personalization) | Up to 10 images/videos; keep bottom edge clear of player-count overlay |
| Game Pass / Badge Icon | Square, `512x512` circular safe zone | Frame focal art inside central circle so circular crops never clip |
| HUD icons & UI panels | `<= 256x256` (small icons) to `<= 512x512` (panels) | Power-of-two sizes not required; Open Cloud upload max `< 8000x8000`, `< 20 MB` |

## Reference routing

- [sprites-and-keyart.md](references/sprites-and-keyart.md): `SliceCenter` 9-slice math, `ResampleMode`, alpha-bleed dilation, sprite atlases (`ImageRectOffset`/`ImageRectSize`), Figma/Canva export caveats, and high-CTR thumbnail rules

## Core production rules

1. **Prefer engine modifiers over PNGs:** use `UICorner`, `UIStroke`, and `UIGradient` for geometric cards and reserve uploaded PNGs for custom illustrations, icons, and 9-slice borders.
2. **Prevent black fringe artifacts (alpha bleed):** Roblox sets fully transparent pixel RGB channels to black on upload. Always run an alpha-bleed pass (dilate edge RGB colors into `alpha = 0` pixels) before exporting PNGs.
3. **Pack sprites with explicit bounds:** group small icons into atlases addressed via `ImageRectOffset` and `ImageRectSize` with `2` to `4` px gutter padding; set `ResampleMode = Enum.ResamplerMode.Pixelated` for pixel art.
4. **Keep store art authentic:** never show mechanics, graphics, or rewards absent from the live build, and never put "free", "Robux!", or discount badges on thumbnails.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Check icon contrast, safe margins, and text-free rules | [ui-ux-design](../ui-ux-design/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-design` |
| Wire `SliceCenter`, `ImageRectOffset`, and `StyleSheet` rules | [ui-ux-systems](../ui-ux-systems/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
| Run Thumbnail Personalization tests and store listing checks | `growth-publishing` | `skill://roblox-optimum/growth-pm/growth-publishing` |
| Align 3D renders or PBR decals with key art | `ugc-3d` | `skill://roblox-optimum/art-3d-ugc/ugc-3d` |
