# Screen recipes

Most Roblox games reuse the same screens. Each recipe gives the skeleton, the states the screen must handle, and the rules that keep it honest and usable on every input. Build the instances with the token sheet, check them with `check_screen`, and work through `ui-ux-systems` `references/edge-cases-and-qa.md`.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Before the first screen

1. **List what players must know and do** from the moment they join, and sort it into the goal, the action at hand, and the player's own state **[Roblox]** ([Choose an art style](https://create.roblox.com/docs/tutorials/curriculums/user-interface-design/choose-an-art-style)).
2. **Draw one flow per task**, from what triggers it to its result, with a separate path for touch, gamepad, and mouse where they differ **[Roblox]** ([Wireframe your layouts](https://create.roblox.com/docs/tutorials/curriculums/user-interface-design/wireframe-your-layouts)). Add the exits: closing halfway, leaving the game, a lost connection, and a refused purchase.
3. **Count the steps.** A task done every minute gets the shortest path; a purchase or a deletion gets a confirmation **[Heuristic]**.
4. **Wireframe in grayscale** with plain boxes, on a phone and a desktop frame, with the chat and player list open and the touch controls drawn in **[Roblox]**.
5. **Test the wireframe** with a few players of the real audience. Give them a task, stay silent, and note where they stop or tap the wrong thing **[Heuristic]**. Fix the flow before anyone draws art.

After release, compare two layouts with Experiments **[Roblox]** ([UI and UX design](https://create.roblox.com/docs/production/game-design/ui-ux-design)); `data-analytics` covers reading the result.

## Layers and the modal queue

- A higher `ScreenGui.DisplayOrder` draws on top **[Roblox]** ([On-screen containers](https://create.roblox.com/docs/ui/on-screen-containers)). Give each layer a band and keep every screen in its band: HUD, then panels, then modals, then tooltips, then toasts, then loading and transitions **[Heuristic]**; Roblox publishes no numbers.
- Use `ZIndexBehavior = Sibling`, so `ZIndex` orders only siblings and the tree decides the rest **[Heuristic]** ([ZIndexBehavior](https://create.roblox.com/docs/reference/engine/enums/ZIndexBehavior)).
- Only one modal at a time. A second request waits in a queue or replaces the first; modals never stack **[Heuristic]**.
- Turn a closed screen off with `ScreenGui.Enabled = false`, which stops its rendering, input, and updates **[Roblox]**.

## Frame every screen the same way

- Put interactive UI in a `ScreenGui` with the default `ScreenInsets = CoreUISafeInsets`, and read the free top bar space from `GuiService.TopbarInset` at runtime **[Roblox]**. Screen shapes and breakpoints live in [layout-and-world-ui.md](layout-and-world-ui.md).
- Give each screen one root frame with `AnchorPoint = Vector2.new(0.5, 0.5)`, a size in Scale, and a `UISizeConstraint` so it stops growing on ultrawide and TV screens **[Heuristic]**.

## HUD

| Zone | Content | Why |
| :--- | :--- | :--- |
| Top, beside the Roblox controls | Currency, compact status pills | Glanceable, out of the thumbs' way |
| Left or right edge, vertically centered | Menu buttons (shop, inventory, quests) | Reachable by thumbs without covering the joystick or jump button |
| Bottom corners | Nothing interactive | The touch thumbstick and jump button live there **[Roblox]** |
| Center | Only short-lived feedback | The world is the main content |

- Keep the HUD to what the player checks during play; everything else opens on demand **[Heuristic]**.
- Show context actions near the target with a `ProximityPrompt` instead of a permanent button **[Roblox]**. A custom prompt (`Style = Custom`) must still show the gamepad glyph, the hold progress, and a tappable button.

## Shop

Skeleton: header with title, balance, and close; a category tab row; a grid of offer cards; a detail pane or confirmation step.

- **Offer card:** icon, name, price with its currency icon, and one state: buyable, too expensive, owned, or locked, each with more than a color change **[Standard]** ([Use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)).
- **Robux purchases** go through `MarketplaceService` prompts, which show Roblox's own confirmation. Never draw an imitation of a Roblox purchase prompt **[Heuristic]**.
- **Room around a purchase:** keep every buy and confirm button away from buttons that players press all the time, and away from the spot of the tap that opened the panel. After unwanted purchases in Fortnite, a settlement with the FTC makes its publisher get a clear yes before every charge **[Standard]** ([refunds](https://www.ftc.gov/enforcement/refunds/fortnite-refunds)), and children of 7 to 10 tap where the last button was about seven times as often as adults **[Heuristic]** ([touch study](https://lisa-anthony.com/wp-content/uploads/2013/04/anthony-et-al-jpuc2013.pdf)).
- **In-game currency:** one confirmation for costly or irreversible purchases, then the result **[Heuristic]**. The server checks price, balance, and ownership; the client only displays them.
- **Offers in neutral words:** write "View item", "See price", or "Open shop". Roblox asks you to avoid lines such as "GET IT NOW" and "LAST CHANCE, ACT NOW" with minors **[Roblox]** ([Presenting products](https://create.roblox.com/docs/production/monetization)).
- **True offers only:** a discount has to end, low stock has to be real, and a countdown has to be right and may never restart for the same item **[Roblox]**. Show the real end of a season as a plain date.
- **The right moment:** leave enough time to buy Robux during play, or do not offer there. Never put a starter pack on the loading screen of a player's first visit **[Roblox]** ([Contextual purchases](https://create.roblox.com/docs/production/game-design/contextual-purchases)).
- **Pending:** disable the buy button from the tap until the server answers, so a double tap never buys twice; the server is idempotent too **[Heuristic]**.

## Gacha and paid random items

Paid random items include anything bought with Robux or with currency bought with Robux, plus keys, spins, re-rolls, pity systems, luck boosts, and paid shop refreshes **[Roblox]** ([Paid random items](https://create.roblox.com/docs/production/monetization/paid-random-items)):

- Show every possible outcome with numeric odds that sum to exactly `100` percent before the purchase. A popup is allowed if it is opened by a control with the word "Info" or "Details"; a bare info icon is not enough.
- Update the shown odds live when a boost is active, pity changes them, or a one-time outcome is removed.
- Every paid roll gives a real reward; never give random rewards for watching video ads.
- Check `PolicyService:GetPolicyInfoForPlayerAsync` in `pcall` and, where `ArePaidRandomItemsRestricted` is true, offer a direct purchase, a disclosed fixed order, or a free path instead. If the check fails, treat the player as restricted **[Heuristic]**.
- The reveal can be dramatic, but it shows the server's result, never a client roll.

## Trade window

- Offer trading only where `IsPaidItemTradingAllowed` is true **[Roblox]** ([PolicyService](https://create.roblox.com/docs/reference/engine/classes/PolicyService)).
- Roblox publishes no trade UI rules; these defend against the common scams **[Heuristic]**:
  - Show both offers side by side, with each item's identity (icon, rarity, and a unique detail), not only its name.
  - Any change to either offer clears both players' acceptance and highlights what changed.
  - Confirm in two steps, with a short countdown after the last change that either player can cancel.
  - The server owns the trade state, validates both inventories, and commits both sides at once or not at all.
- If either player leaves, dies, or respawns, the server cancels the trade and both clients rebuild from its state.

## Inventory

Skeleton: header with capacity (`42 / 100`), filter or sort controls, the item grid, and a detail pane for the selected item with its actions.

- Selection lives in data, so it survives sorting, filtering, and scrolling; the detail pane reads the selected record, never a cell.
- Grids that can outgrow a screen or two recycle cells; see `ui-ux-systems` `references/inventory-virtualization.md`.
- Compare stats against the equipped item with signed differences that carry an arrow or sign, not only green and red **[Standard]**.
- States: empty (how to get the first item), full (shown before a pickup is lost), equipped (a badge), and action pending.

## Combat HUD

All **[Heuristic]**:

- **Health and shield:** a segmented bar shows chunks at a glance; a delayed trailing bar shows how much a hit took.
- **Damage direction:** an arc at the screen edge pointing toward the source, fading in about a second.
- **Hit markers and reticles:** small, at the center, and brief; let the reticle widen with spread.
- **Cooldowns:** a radial sweep (a conical `UIGradient`, see `art-2d` `references/native-drawing.md`) with the remaining seconds as a number.
- **Kill feed and event log:** a short capped list that ages out.
- Floating damage numbers come from a pool with a cap; see `ui-ux-systems` `references/motion.md`.

## RPG and world screens

All **[Heuristic]**:

- **Dialogue:** a name, a portrait, text revealed with `MaxVisibleGraphemes`, a skip control, and choices that are focusable buttons.
- **Quest tracker:** collapsible, one active quest shown in full, the rest as one line each.
- **Minimap or compass:** throttle marker updates and show off-screen objectives at the edge, pointing toward them.
- **Crafting:** the recipe, what the player has against what it needs, and the result before confirming.
- **Tooltips:** hover on desktop; a long press (`SecondaryActivated`) or a tap on an inspect button on touch and gamepad.

## System and social screens

All **[Heuristic]** unless labeled:

- **Onboarding:** show before you tell. An arrow, a spotlight on the real button, or a trail in the world needs no translation and helps players who are still learning to read **[Roblox]** ([Onboarding techniques](https://create.roblox.com/docs/production/game-design/onboarding-techniques)). One step at a time, skippable, and never repeated after it is done.
- **Hints and later features:** let a timed hint appear only after most playtesters would have finished the step, and explain a feature when the player first needs it **[Roblox]**.
- **Notifications and toasts:** a queue with a cap and duplicate merging, so ten pickups become one toast with a count; badge counts stop at `99+`.
- **Settings:** music and effects volume, controls, and the game's own accessibility options **[Roblox]** ([Accessibility](https://create.roblox.com/docs/production/publishing/accessibility)). Rebinding uses the Input Action System, and `Esc`, `ButtonStart`, `F9`, `F11`, `F12`, and `PrintScreen` stay reserved **[Roblox]** ([Input Action System](https://create.roblox.com/docs/input/input-action-system)).
- **Loading:** `ReplicatedFirst:RemoveDefaultLoadingScreen()` removes Roblox's screen at once, so call it only when yours is ready; assets your loading screen uses also live in `ReplicatedFirst` **[Roblox]** ([ReplicatedFirst](https://create.roblox.com/docs/reference/engine/classes/ReplicatedFirst)). Show honest progress, give a skip or timeout, and never wait forever on `PreloadAsync`.
- **Errors and reconnects:** say what failed in plain words, keep the player's place, and offer a retry; never show a balance of `0` while data is still loading.

## Copy

Label buttons with the action and its object ("Buy sword", "Equip"), not "OK" or "Yes"; name what a destructive action loses ("Sell 3 gems") **[Heuristic]**.

## Every screen, every state

| State | Minimum |
| :--- | :--- |
| Loading | A placeholder with the final layout, so nothing jumps when data arrives |
| Empty | Why it is empty and what to do next |
| Error | What failed in plain words and a retry |
| Pending action | The control disabled and a progress cue until the server answers |
| Success | Brief feedback at the place the player is looking |

## Proof

1. Run `check_screen` on each screen and repair every `FIX`.
2. Complete each screen's main task with a gamepad only.
3. Force each state (empty list, failed request, slow request) and confirm the screen shows the row above.
4. Tap buy twenty times quickly and confirm exactly one purchase; edit a trade offer after acceptance and confirm both acceptances clear.
