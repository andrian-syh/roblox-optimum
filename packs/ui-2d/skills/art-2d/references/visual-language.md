# Visual language for game UI

A game's UI reads as one product when a few decisions are made once and every screen follows them: the style, the shape language, the corner and stroke scale, the elevation levels, the color roles, and the icon grid. This page covers those decisions. Native drawing APIs live in [native-drawing.md](native-drawing.md); contrast and colorblind rules live in `ui-ux-design` `references/ergonomics-and-a11y.md`.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Pick one style

No authority defines game UI styles; this table maps common ones to the features that build them **[Heuristic]**.

| Style | Signature | Built with |
| :--- | :--- | :--- |
| Clean minimal | Flat surfaces, generous spacing, one accent | `UICorner`, a thin `UIStroke`, solid fills |
| Glossy casual | Thick outlines, top highlight, soft drop shadow, bouncy motion | `UIGradient` highlight, heavy `UIStroke`, `UIShadow` |
| Hand-painted or anime | Painted frames, brush texture, cel shading | 9-slice images (see [sprites-and-atlases.md](sprites-and-atlases.md)) |
| Pixel art | Hard pixel edges, limited palette | Images with `ResampleMode = Pixelated`, integer scales |
| Sci-fi | Angled corners, thin glowing lines, readouts | `Path2D`, conical or radial `UIGradient`, `LineJoinMode = Bevel` |
| Diegetic | UI that exists in the world | `SurfaceGui` and `BillboardGui` (see `ui-ux-design` `references/layout-and-world-ui.md`) |

Write the chosen style, its tokens, and two reference screens into the project before building more screens.

## Shape language

- Rounded shapes read as friendly and safe; sharp angles read as dangerous, technical, or urgent. Use one family for the whole UI and break it only on purpose, such as a warning **[Heuristic]**.
- **Nested corners:** an inner radius equals the outer radius minus the padding between them, so the curves stay parallel; never reuse the outer radius inside **[Standard]** ([Material corner radius](https://m3.material.io/styles/shape/corner-radius-scale)). Clamp at `0` when the padding exceeds the radius.
- Use Offset radii when nesting. A Scale radius is relative to each object's own shortest side, so the subtraction does not hold in Scale **[Roblox]** ([UICorner](https://create.roblox.com/docs/reference/engine/classes/UICorner)).
- Material's corner scale (`0`, `4`, `8`, `12`, `16`, `20`, `28`, `32`, `48` dp, and full) is a usable starting ladder; pick three steps by role: control, card, panel **[Standard]**.

## Strokes and elevation

- Give strokes a hierarchy: the heaviest on the primary panel or button, a medium weight on cards, and `1` px on dividers **[Heuristic]**.
- Define a few elevation levels (flat, raised, overlay, modal) and map each to one `UIShadow` token, so depth means the same thing everywhere **[Heuristic]**.
- One depth cue per surface. A gradient, a stroke, and a shadow on every element is the clearest sign of unconsidered UI; use each as a deliberate token for one role **[Heuristic]**.

## Color as art direction

- Name color tokens by role, never by hue: `Surface`, `SurfaceRaised`, `Ink`, `InkMuted`, `Accent`, `Success`, `Warning`, `Danger`, each currency, each rarity tier, and `Scrim` **[Heuristic]**.
- The `60-30-10` split (dominant, secondary, accent) is a convention, not a rule **[Heuristic]**. The working rule is that the accent appears only on the primary action and live state.
- Build tint and shade ramps in a perceptual space such as OKLCH, where lightness steps look even, then export hex values and load them with `Color3.fromHex` **[Standard]** ([CSS Color 4](https://www.w3.org/TR/css-color-4/)). `Color3` has no OKLCH constructor **[Roblox]** ([Color3](https://create.roblox.com/docs/reference/engine/datatypes/Color3)).
- Shift hue slightly toward warm in highlights and cool in shadows, instead of only darkening, so ramps stay lively **[Heuristic]**.
- State ramps (`Hover`, `Press`, `Selected`, `Disabled`) must keep each state's text contrast; check every step with `Color3:GetContrastRatio` **[Roblox]**.
- Rarity colors follow genre habit (gray, green, blue, purple, orange) **[Heuristic]**; each tier also needs a shape, label, or pip count, because color alone fails colorblind players **[Standard]** ([WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)).

## Icon craft

- Material's system icon grid: `24` dp canvas, `20` dp live area, `2` dp padding; keyline shapes of an `18x18` square, a `20` dp circle, and `20x16` and `16x20` rectangles; `2` dp strokes (`1.5` for complex shapes); square interior corners **[Standard]** ([Material system icons](https://m2.material.io/design/iconography/system-icons.html)).
- Keylines balance optical weight: a circle drawn to the square's size looks smaller, so circles use the larger keyline **[Standard]**.
- Keep one size, detail level, stroke weight, and perspective across a set, and center optically, not geometrically **[Standard]** ([Apple icons](https://developer.apple.com/design/human-interface-guidelines/icons)).
- Detail by display size: at `16` px only the silhouette, at `24` px one interior detail, at `48` px full detail. Author at twice the largest size, downscale, and inspect each size **[Heuristic]**.
- Store icons, thumbnails, and item icon sets live in [icons-and-thumbnails.md](icons-and-thumbnails.md).

## Proof

1. Write the style, color roles, corner steps, stroke weights, and elevation levels in the project, and check new screens against them.
2. Convert one screen to grayscale and confirm every state still reads.
3. Lay every icon out in one grid at `16`, `24`, and `48` px and look for one whose weight, size, or perspective differs.
