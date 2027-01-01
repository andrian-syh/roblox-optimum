# Native drawing and specialty frames

Roblox can draw most UI chrome without images: corners, strokes, shadows, gradients, and curves. Engine-drawn chrome scales to every screen, recolors through `StyleSheet` tokens, and costs no texture memory. This page lists what each drawing object and specialty frame does, its limits, and its maturity. Raster art lives in [sprites-and-atlases.md](sprites-and-atlases.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline, **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

An API reference page existing does not mean a feature has shipped. Check maturity in `eng-luau` `references/currency/ui-input-audio.md` before relying on one.

## Drawing objects

### UICorner

- `CornerRadius` sets all four corners; `TopLeftRadius`, `TopRightRadius`, `BottomRightRadius`, and `BottomLeftRadius` set them one by one. Per-corner radii are fully released, although the reference page still calls them beta **[Roblox]** ([UICorner](https://create.roblox.com/docs/reference/engine/classes/UICorner), [release](https://devforum.roblox.com/t/4636263)).
- A Scale radius is relative to the object's shortest side; above half it makes a pill. It clips input, not descendants, and cannot be applied to a `ScrollingFrame` **[Roblox]**.
- Do not set `CornerRadius` and per-corner radii in the same style rule **[Roblox]**.

### UIStroke

- `ApplyStrokeMode`: `Contextual` (outlines text, the default) or `Border` (outlines the frame). `LineJoinMode`: `Round`, `Bevel`, or `Miter` **[Roblox]** ([UIStroke](https://create.roblox.com/docs/reference/engine/classes/UIStroke)).
- Border strokes also take `BorderStrokePosition` (`Outer`, `Center`, `Inner`) and `BorderOffset`. `StrokeSizingMode` is `FixedSize` (pixels) or `ScaledSize` (a fraction of the parent's shortest side, or of the font size for text) **[Roblox]**.
- An object can carry several border strokes. Keep fewer than `300` strokes on screen **[Roblox]** ([staff guidance](https://devforum.roblox.com/t/3958036)).
- Never tween `Thickness` on a text stroke; each step re-renders the glyphs at a new size.

### UIShadow

- `BlurRadius`, `Color`, `Transparency`, `Offset`, `Spread`, `Inset`, `ShowBehindParent`, and `Mode` (`Enum.ApplyShadowMode.Shape` or `Text`) **[Roblox]** ([UIShadow](https://create.roblox.com/docs/reference/engine/classes/UIShadow)).
- `Spread`, `Inset`, and `ShowBehindParent` do nothing in `Text` mode, and `ShowBehindParent` does nothing when `Inset` is on. A shadow follows `UICorner` and `Rotation`, and a child `UIGradient` colors it; it does not follow `Path2D` **[Roblox]**.
- Keep fewer than `100` shadows on screen **[Roblox]** ([staff guidance](https://devforum.roblox.com/t/4934553)).
- Shadows or strokes that share one `ZIndex` draw in no fixed order, so number them when an object has several **[Roblox]** ([Appearance modifiers](https://create.roblox.com/docs/ui/appearance-modifiers)).

### UIGradient

- `Color`, `Transparency`, `Offset`, `Rotation`, `Scale`, `TileMode` (`Clamp`, `Repeat`, `Mirror`), and `Type` (`Linear`, `Radial`, `Conical`, `Elliptical`), all fully released **[Roblox]** ([UIGradient](https://create.roblox.com/docs/reference/engine/classes/UIGradient), [release](https://devforum.roblox.com/t/4846594)).
- A conical gradient draws a radial progress ring or cooldown without a sprite sheet.
- Animate `Offset` and `Rotation` for sheens and wipes; changing `Color` or `Transparency` often costs more. A gradient does not apply to descendants and cannot be used on a `ScrollingFrame` or `TextBox` **[Roblox]**.

### Path2D

- Draws a cubic spline stroke under any `GuiObject`: connectors, skill trees, graphs, and sci-fi frames **[Roblox]** ([Path2D](https://create.roblox.com/docs/reference/engine/classes/Path2D)).
- The reference gives both `50` and `100` as the control point limit; read `GetMaxControlPoints()` at runtime and design for `50` **[Roblox]**.
- `GetPositionOnCurveArcLength` returns evenly spaced points for motion along the path (probed in Studio). A `UIGradient` works on a path; a `UIShadow` does not.

## Specialty frames

| Frame | Use | Limits |
| :--- | :--- | :--- |
| `CanvasGroup` | Fading or tinting a group as one (`GroupTransparency`, `GroupColor3`), rounded or rotated clipping | Renders to an extra texture whose memory is capped by quality level; over the cap it renders blank. Keep it small and its size static **[Roblox]** ([CanvasGroup](https://create.roblox.com/docs/reference/engine/classes/CanvasGroup)). Low graphics levels blur it, and many at once can fail with no published limit **[Heuristic]**, so use one only while the fade runs |
| `ViewportFrame` | A 3D preview in UI | No shadows or post-processing; `Neon` and `Glass` at lowest quality; environment lighting off unless a `Sky` child is added **[Roblox]** ([ViewportFrame](https://create.roblox.com/docs/reference/engine/classes/ViewportFrame)). One preview pane, not one per grid cell |
| `VideoFrame` | Cutscenes, trailers in a menu | At most `2` playing at once; no alpha channel; uploads up to `5` minutes **[Roblox]** ([Video frames](https://create.roblox.com/docs/ui/video-frames)). Clear `Video` when unused |
| `EditableImage` | Runtime painting or generated images | At most `1024x1024`, not resizable; only one updates on screen per frame; client memory budget; published games need the mesh and image APIs enabled **[Roblox]** ([EditableImage](https://create.roblox.com/docs/reference/engine/classes/EditableImage)) |
| `UIBlur` | Frosted backgrounds | **[Studio Beta]**: up to `10` active covering at most `1.5` screens, one for each object, `ScreenGui` only, not inside a `CanvasGroup`, and only behind a partly transparent background; cannot be published ([UIBlur](https://devforum.roblox.com/t/5025072)). Ship a semi-transparent scrim instead |
| `AnimationPlayer` under an `ImageLabel` | Animated images | **[Studio Beta]**; cannot be published ([AnimatedImage](https://devforum.roblox.com/t/5012654)). Ship sprite-sheet stepping (see `ui-ux-systems` `references/motion.md`) |

## Loading

Preload only what the first screen needs with `ContentProvider:PreloadAsync`, never the whole place; `Preload` without `Async` is deprecated, and the engine may unload textures of hidden instances later anyway **[Roblox]** ([ContentProvider](https://create.roblox.com/docs/reference/engine/classes/ContentProvider)). Preloading fonts stops `TextService:GetTextBoundsAsync` from yielding on first use.

## Proof

1. Build one screen with engine chrome only and compare it with the image version at the smallest and largest device in Device Emulator.
2. Count `UIStroke` and `UIShadow` instances on the busiest screen with a read-back; stay under `300` and `100`.
3. Open the screen at graphics level `1` and on a real low-end phone, and confirm no `CanvasGroup` renders blank. Studio's memory simulation only changes how much of the world streams in **[Roblox]** ([Performance Simulator](https://devforum.roblox.com/t/4979313)).
4. Search shipping code for `UIBlur` and `AnimationPlayer`; neither may appear outside Studio-only tools.
