# From a design file to Roblox UI

Figma frames, Stitch screens, and web mockups describe boxes on a page. This page turns one into native Roblox UI: tokens first, then the tree, then the states a mockup never shows. Getting the design out of the tool is covered in `art-2d` `references/tool-connections.md` and `references/generative-2d.md`.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline, **[Vendor]** the design tool's own docs, **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Steps

1. **Collect** the frame's structure, its variables or CSS values, one screenshot, and the frame size it was drawn at. Figma's `get_design_context` answers in React and Tailwind unless you ask for something else **[Vendor]**, so read it as a description of the tree. A picture alone gives guesses, so say so when it is all you have.
2. **Settle the gaps with the user:** which data fills each label, what each button does, and which design wins when it conflicts with the project's existing style. The project's `StyleSheet` wins by default.
3. **Tokens:** map the design's colors, radii, spacing, and type onto the roles the project has. Add a token only for a role that is missing; merge near-duplicates such as two grays one step apart. Structure lives in [stylesheets-and-patterns.md](stylesheets-and-patterns.md#token-architecture).
4. **Tree:** translate with the table below. Copy the grouping, never the coordinates: a mockup is one screen size, and Roblox UI has to fit all of them.
5. **Art:** export only what the engine cannot draw, through `art-2d` `references/image-intake.md`.
6. **Complete it:** add the loading, empty, error, pending, and disabled states, gamepad focus, and the `Small` and `Large` layouts from `ui-ux-design`.
7. **Build** with the recipe in `eng-luau` `references/ui-design.md`, **call `check_screen`**, and repair what it names. Only then compare a capture with the screenshot side by side.

Fusion, React-Lua, and Vide projects take the same translation in their own idiom, written as components and not as hand-made instances.

## Translation table

| Figma or CSS | Roblox | Watch for |
| :--- | :--- | :--- |
| Auto layout, `display: flex` | `UIListLayout` with `FillDirection`, `Padding`, and alignment | `gap` is `Padding`; inner padding is a `UIPadding` |
| Fill container, `flex-grow` | `UIFlexItem`, or `HorizontalFlex` and `VerticalFlex` | There is no `UIFlexLayout` class |
| Hug contents | `AutomaticSize` | Its children must not use Scale on that axis |
| `display: grid` with equal cells | `UIGridLayout` | Unequal columns need nested lists |
| Absolute position, constraints | `AnchorPoint` with `Position` in Scale | A `right: 16px` becomes `UDim2.new(1, -16, ...)` with anchor `1` |
| `max-width`, `aspect-ratio` | `UISizeConstraint`, `UIAspectRatioConstraint` | They override the layout |
| `border-radius` | `UICorner` with an Offset radius | `50%` on a square is a Scale of `0.5` |
| `border` | `UIStroke` with `ApplyStrokeMode = Border` | Set `BorderStrokePosition`; a design tool's stroke is often inside. Set `BorderSizePixel` to `0`, or every new object keeps a thin dark border |
| `box-shadow: x y blur spread` | `UIShadow`: `Offset`, `BlurRadius`, `Spread` | One `UIShadow` for each CSS shadow, ordered with `ZIndex`; drop the ones the style does not need |
| `linear-gradient(angle)` | `UIGradient` with `Rotation` = CSS angle minus `90` | CSS `180deg` runs down, which is `90` in Roblox |
| `radial-gradient`, `conic-gradient` | `UIGradient.Type` `Radial` or `Conical` | A CSS cone starts at the top and a Roblox cone at the right, so subtract `90` here too |
| `opacity` on one element | `BackgroundTransparency` and `TextTransparency` = `1` minus opacity | Children do not inherit it; a group fade is a `CanvasGroup` |
| `backdrop-filter: blur` | A semi-transparent scrim | `UIBlur` cannot ship yet |
| `overflow: auto` | `ScrollingFrame` | Long lists recycle cells |
| `z-index` | `ZIndex` among siblings, `DisplayOrder` between screens | |
| `line-height` | `LineHeight`, from `1` to `3` | Roblox measures it against the font's size |
| `letter-spacing` | No property | Choose a wider font family |
| `:hover`, `:active` | `:Hover`, `:Press` rules | Touch has no hover, so nothing may depend on it |
| `@media (max-width)` | `@ViewportDisplaySizeSmall` | Named sizes, not pixel breakpoints |
| `transition`, custom curves | Styling Transitions with the nearest `EasingStyle` | |
| `<input>` | `TextBox` | Filter what other players will see |

The style, gradient, shadow, and text rows come from the Roblox reference and a Studio probe **[Roblox]** ([CSS comparisons](https://create.roblox.com/docs/ui/styling/css-comparisons), [UIGradient](https://create.roblox.com/docs/reference/engine/classes/UIGradient), [UIShadow](https://create.roblox.com/docs/reference/engine/classes/UIShadow), [TextLabel](https://create.roblox.com/docs/reference/engine/classes/TextLabel)); the layout advice is **[Heuristic]**.

## Tokens from a file

A design system can arrive as JSON in the Design Tokens format, which has a stable version **[Standard]** ([Design Tokens Community Group](https://www.designtokens.org/)). Figma exports a collection of variables as JSON from the Variables view and imports this format, without MCP and on every plan except Starter **[Vendor]** ([modes](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables)), and `npx @google/design.md export --format dtcg DESIGN.md` writes it from a `DESIGN.md` **[Vendor]** ([DESIGN.md](https://github.com/google-labs-code/design.md)). Turn each token into an attribute of the token `StyleSheet`. Rules can use all of these as `$Name` (probed in Studio):

| Token | Attribute | Watch for |
| :--- | :--- | :--- |
| Color: `colorSpace`, `components`, and an optional `alpha` and `hex` | `Color3` | Alpha becomes a number of its own, because Roblox keeps `1` minus alpha in a transparency property |
| Dimension: a value in `px` or `rem` | A number for text sizes, a `UDim` with that offset for radii and padding | `1rem` is `16` px |
| Font family and weight | `Font` | Check that Roblox has the family |
| Line height | A number | It multiplies the font size there; Roblox takes `1` to `3` |
| Gradient | `ColorSequence`, and a `NumberSequence` for alpha | The token has no angle |
| Shadow | One attribute for each value of `UIShadow` | A token can hold several shadows |

## Values that need a decision

- **Pixels:** Offset units are not device pixels, so a design drawn at `1920x1080` is far too large on a phone. Read the frame size, keep touch sizes and text at their `ui-ux-design` floors, and turn container widths into Scale **[Heuristic]**.
- **Strokes:** a fixed `Thickness` looks heavy on a phone and thin on a 4K screen. Set `StrokeSizingMode` to `ScaledSize` where the line has to keep its share of the shape **[Heuristic]**.
- **Text size:** never scale a mockup's text down to fit a phone. Below the floor, cut words or change the layout.
- **Fonts:** use a family Roblox has, and check it with `TextService:GetFamilyInfoAsync` before you write it into a token. Text gets wider or narrower with the new family, so measure every fixed-width label again.
- **Icons:** web icon fonts and inline SVG do not exist here. Replace each with an image from the project's icon set.
- **Contrast:** check each text and background pair of the tokens with `Color3:GetContrastRatio` before you build. Generated and trendy designs often use gray text that fails `4.5:1`.

## What a mockup leaves out

- Roblox's top bar, the thumbstick, and the jump button cover the top strip and both lower corners.
- Names of twenty characters, prices of a billion, and German labels.
- A controller, a TV, a portrait phone, and the player's larger text setting.
- Slow data, a refused purchase, and an empty list.

Check each against [edge-cases-and-qa.md](edge-cases-and-qa.md).

## Proof

1. No instance holds a raw color, radius, or text size that a token covers.
2. Nothing on the screen is a flattened picture of text, a button, or a panel.
3. `check_screen` finds nothing to repair on a phone, a tablet, and a TV, not only at the mockup's size.
4. Every label shows live data or a marked empty state, and no number or name came from the mockup.
