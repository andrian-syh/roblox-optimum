# Icons, item icons, and thumbnails

The icon and thumbnails are the first thing a player sees, usually at a fraction of the size they were drawn. This page covers how to make them. Testing and rotating thumbnails on the live listing belongs to `growth-publishing`.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Specifications

| Asset | Specification | Source |
| :--- | :--- | :--- |
| Experience icon | Square, at least `512x512` px; shown as small as `150x150`; moderated; one per locale **[Roblox]** | [Experience icons](https://create.roblox.com/docs/production/publishing/experience-icons) |
| Experience thumbnail | `16:9`, ideally `1920x1080`; `.jpg`, `.gif`, `.png`, `.tga`, `.bmp`; other ratios are stretched to `16:9`; up to `10` images or videos on the details page **[Roblox]** | [Thumbnails](https://create.roblox.com/docs/production/publishing/thumbnails) |
| Thumbnail Personalization | `2` to `5` active images, each under `3 MB` at `1920x1080`; ranks by qualified play-through rate **[Roblox]** | [Thumbnails](https://create.roblox.com/docs/production/publishing/thumbnails) |
| Home recommendations | At least one custom thumbnail is required to be eligible, per a DevForum announcement whose author role was not confirmed **[Verify]** | [DevForum announcement](https://devforum.roblox.com/t/4945086) |
| Pass icon | Up to `512x512` px; `.jpg`, `.png`, `.bmp`; displayed as a circle **[Roblox]** | [Passes](https://create.roblox.com/docs/production/monetization/passes) |
| Badge icon | `512x512` template; cropped to a circle, so keep key content and text inside it **[Roblox]** | [Badges](https://create.roblox.com/docs/production/publishing/badges) |
| `rbxthumb` item image | `type=Asset` serves only `150x150` and `420x420` **[Roblox]** | [Assets](https://create.roblox.com/docs/projects/assets) |

The icon page sets no safe area, file format, or file size cap. Do not invent one and present it as a Roblox rule.

## Experience icon

Roblox asks for an icon that expresses the theme, tone, and genre, stays unique and relevant, avoids ambiguous graphics, and uses color and contrast that match the mood **[Roblox]**. In practice:

- One subject, large and centered, with a silhouette that reads at `150x150` **[Heuristic]**.
- Strong separation between subject and background through value contrast, not color alone **[Standard]** ([XAG 102](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-102-contrast)).
- No small text, no corner symbols, and nothing that only reads at full size.

Check it by exporting a `150x150` copy and viewing it next to three icons from the same genre. If the subject is not obvious in one glance, simplify.

## Thumbnails

Roblox's documented rules **[Roblox]**:

- Keep essential text and subjects away from the bottom edge, where metadata such as the player count may cover them.
- Avoid unclear imagery and ambiguous graphics. Every thumbnail is moderated against the Community Rules and Terms of Use.
- Video thumbnails must show real gameplay, with no misrepresented gameplay or UI, no external footage, no voice-over or lyrics, overlay text only to describe gameplay, and no promotional claims such as "50% off" or "Free UGC!". Rejected videos still count against the `3` uploads per month.

The video rules are the only official ban on promotional claims. Applying the same restraint to image thumbnails is sound practice **[Heuristic]** and keeps the listing honest: Roblox states it reduces the visibility of experiences with misleading titles or thumbnails ([Discovery roadmap](https://devforum.roblox.com/t/3557533)).

Composition that tends to test well **[Heuristic]**:

- One focal moment: a character mid-action, a landmark, or a reward the player can actually earn.
- Depth through foreground, subject, and background layers, lit from one direction.
- A color mood that matches the genre, with the subject the highest-contrast area of the frame.
- Variants that differ in idea (gameplay, character, place, motivation), not only in color grading, because Personalization learns from real differences **[Roblox]** ([staff tips](https://devforum.roblox.com/t/3471689)).

## Item and UI icons

An inventory or shop needs dozens of icons that read as one set **[Heuristic]**:

- One camera angle and field of view per category, one light direction (Material uses a virtual light from the top left **[Standard]**, [Material iconography](https://m2.material.io/design/iconography)), the same padding, and the same outline weight.
- No thin strokes that vanish at small sizes.
- Rarity drawn as a separate frame layer with a shape, pip count, or label, never color alone **[Standard]** ([XAG 102](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-102-contrast)). The gray, green, blue, purple, orange ladder is a genre habit **[Heuristic]**; check each tier color against the real card background at `3:1` or better.

Ways to produce item icons, cheapest at runtime first:

1. **Pre-rendered images:** render in Studio or Blender with the fixed camera and light, export, and pack into an atlas (see `sprites-and-atlases.md`). One image per cell is the cheapest to draw.
2. **`rbxthumb`:** `rbxthumb://type=Asset&id=<assetId>&w=150&h=150` for catalog assets, at `150` or `420` only.
3. **Live `ViewportFrame`:** one per item renders a real 3D model. A `ViewportFrame` has no shadows or post-processing, and `Neon` and `Glass` render at lowest quality **[Roblox]** ([ViewportFrame](https://create.roblox.com/docs/reference/engine/classes/ViewportFrame)). Many live viewports in a scrolling list cost more than images **[Heuristic]**, so use them for a single preview pane, not for every grid cell.

Roblox has no API that saves a `ViewportFrame` render as an uploadable image. `CaptureService` screenshots return a temporary content ID that cannot be uploaded **[Roblox]** ([CaptureService](https://create.roblox.com/docs/reference/engine/classes/CaptureService)).

## Proof

Before an icon or thumbnail ships:

1. View the experience icon at `150x150` and the thumbnail at phone Home-row size.
2. Cover the bottom tenth of each thumbnail and confirm nothing essential is lost.
3. Confirm every pictured item, mechanic, and reward exists in the live build.
4. Lay the full item icon set out in one grid and look for an icon whose angle, light, or padding differs from the rest.
