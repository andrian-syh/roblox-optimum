# Typography, text, and localization

Text carries most of a game's information, and it breaks in more ways than any other UI element: too small on a TV, cut off in German, garbled by a player name, or unreadable in Arabic. This page covers fonts, sizes, truncation, rich text, input fields, filtering, and localization. Contrast and minimum sizes live in [ergonomics-and-a11y.md](ergonomics-and-a11y.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Type system

- Use one or two families: a display face for titles and numbers, a readable face for body text, and at most four or five sizes and two weights, all held as `StyleSheet` tokens **[Heuristic]**.
- Set fonts with `FontFace` and a `Font`: `Font.new(family, weight, style)`, `Font.fromEnum`, `Font.fromName`, or `Font.fromId` for Creator Store fonts; `TextService:GetFamilyInfoAsync` lists a family's faces **[Roblox]** ([Font](https://create.roblox.com/docs/reference/engine/datatypes/Font)).
- `OpenTypeFeatures` turns on a supported subset of OpenType features, such as `zero` and `ss03`; unsupported ones are reported in `OpenTypeFeaturesError` **[Roblox]** ([OpenType features](https://devforum.roblox.com/t/3065736)). The supported list does not include tabular figures (`tnum`), so give counters, timers, and currency a monospaced family or a fixed-width right-aligned box so the digits do not jitter **[Heuristic]**.
- Keep body lines short enough to read in one sweep, and left-align body text; center only titles and short labels **[Heuristic]**.

## Sizing text that scales

- Prefer fixed `TextSize` tokens with `AutomaticSize` and `TextWrapped`. They follow the player's `GuiService.PreferredTextSize`, while `TextScaled` text ignores it **[Roblox]** ([Accessibility](https://create.roblox.com/docs/production/publishing/accessibility)).
- Keep `TextScaled` for short display text, bounded by a `UITextSizeConstraint` whose `MinTextSize` is at least `9` **[Roblox]** ([UITextSizeConstraint](https://create.roblox.com/docs/reference/engine/classes/UITextSizeConstraint)). A `MaxTextSize` also stops the player's larger text setting from growing that label. Turning `TextScaled` on also turns `TextWrapped` on, and turning `TextWrapped` off afterwards turns `TextScaled` off, which leaves the text at its `TextSize` (probed in Studio).
- XAG 101 targets a glyph height of `18` px on PC and `26` px on console at 1080p, and `18` px at 100 DPI on mobile **[Standard]**; `TextSize` is larger than glyph height, so a `TextSize` below those numbers is certainly too small, and one above them still needs a look on screen. `check_ui_spec` reports it as `text-size-too-small` (Advisory).

## Fitting and truncating

- `TextTruncate` is `None`, `AtEnd` (at a word boundary when it can), or `SplitWord` **[Roblox]** (probed in Studio). Truncate names and item titles, never prices, counts, or warnings.
- Measure text with `TextService:GetTextBoundsAsync`, which supports every font and yields while the font loads; `GetTextSize` works only with the old `Enum.Font` values **[Roblox]** ([TextService](https://create.roblox.com/docs/reference/engine/classes/TextService)). Preload fonts the first screen uses so measuring does not yield there.
- A single unbroken word (a long username, a URL, a compound word) cannot wrap. Bound the box with `UISizeConstraint` and truncate it. `TextFits` is `false` when wrapping, truncation, or scaling still leaves text out **[Roblox]**, and `check_screen` reports it.

## Rich text

Supported tags **[Roblox]** ([Rich text](https://create.roblox.com/docs/ui/rich-text)):

| Tag | Effect |
| :--- | :--- |
| `<font color size face family weight transparency>` | Color, size, font, weight, transparency |
| `<stroke color thickness transparency joins sizing>` | Outline |
| `<b>`, `<i>`, `<u>`, `<s>` | Bold, italic, underline, strikethrough |
| `<uppercase>` or `<uc>`, `<smallcaps>` or `<sc>` | Case changes |
| `<mark color transparency>` | Highlight |
| `<br />` | Line break |
| `<!-- -->` | Comment |

- **Escape every string you did not write** before placing it in rich text, replacing `&` first, then `<`, `>`, `"`, and `'` with `&amp;`, `&lt;`, `&gt;`, `&quot;`, and `&apos;` **[Roblox]**. A player named `<font size="99">` otherwise restyles the label. Turn `RichText` off on labels that never need it.
- Localization strips rich text tags, so put the tags in the translated strings too **[Roblox]**.

## Typewriter reveals and graphemes

- Reveal text with `MaxVisibleGraphemes`, which counts whole characters and keeps the layout as if all text were shown, so lines do not reflow mid-reveal **[Roblox]** ([TextLabel](https://create.roblox.com/docs/reference/engine/classes/TextLabel)).
- Count with `utf8.graphemes(label.ContentText)`; `ContentText` is the text without rich tags. Never cut text with `string.sub` or `#`, which split emoji, accented letters, and Thai or CJK clusters **[Roblox]**.

## Text input

- `TextBox` offers `ClearTextOnFocus`, `MultiLine`, `TextEditable`, and `ShowNativeInput`; `FocusLost(enterPressed, input)` fires when typing ends, and `ReturnPressedFromOnScreenKeyboard` fires for the on-screen keyboard's return key **[Roblox]** ([TextBox](https://create.roblox.com/docs/reference/engine/classes/TextBox)).
- `TextBox.ReturnKeyType` is not available to game scripts (probed in Studio: it needs `RobloxScript` capability), so never write it.
- The on-screen keyboard can cover a bottom field. Read `UserInputService.OnScreenKeyboardVisible`, `OnScreenKeyboardPosition`, and `OnScreenKeyboardSize`, and move the panel up while it shows **[Roblox]** ([UserInputService](https://create.roblox.com/docs/reference/engine/classes/UserInputService)).
- Validate length and content on submit, not on every keystroke, and send the text to the server once.

## Filtering player text

- Any player-written text shown to other players outside the chat (signs, pet names, notes) must pass `TextService:FilterStringAsync(text, fromUserId)` on the server, then be read for its audience from the returned `TextFilterResult` **[Roblox]** ([Text filtering](https://create.roblox.com/docs/ui/text-filtering)). The call throws when the author is not in that server.
- Accept at most one submission per player every 60 seconds on such a surface, enforced on the server **[Roblox]** ([Temporary limits](https://create.roblox.com/docs/ui/temporary-limits)). Anything faster counts as chat and belongs in `TextChatService`; show the player when they can submit again.
- It yields and can fail: wrap it in `pcall` and show nothing, never the raw text, when it fails **[Heuristic]**.
- Chat through `TextChatService` is filtered automatically; style it with `ChatWindowConfiguration`, `BubbleChatConfiguration`, and `TextChannelWindow` **[Roblox]**.

## Localization

- `AutoLocalize` captures and translates UI text. Turn it off for player names, numbers, and filtered player text **[Roblox]** ([GuiBase2d](https://create.roblox.com/docs/reference/engine/classes/GuiBase2d)). Automatic capture takes only `PlaceholderText` from a `TextBox`, so register strings that scripts set at runtime yourself **[Roblox]**.
- In scripts, `Translator:FormatByKey(key, args)` takes an array for numbered parameters and a table for named ones, and throws on a missing key or argument, so wrap it in `pcall` **[Roblox]** ([Translator](https://create.roblox.com/docs/reference/engine/classes/Translator)).
- Keep words out of images. Roblox can translate text inside in-game images, but only in a beta for seven languages that is off by default, and never in icons or thumbnails **[Beta]** **[Roblox]** ([Image translations](https://create.roblox.com/docs/production/localization/image-translations)).
- For plural and gender forms, use one key per form and choose it in code **[Heuristic]**.
- Leave about `30` to `40` percent extra room for translated text **[Heuristic]**, and test with a pseudo-localized string about `140` percent of the English length.
- Right-to-left text is on by default (`StarterGui.RtlTextSupport`), and `TextDirection` sets `Auto`, `LeftToRight`, or `RightToLeft` per label; Arabic is a supported language **[Roblox]** ([RTL text](https://devforum.roblox.com/t/2502404)). Text direction does not reorder a layout, so check right-to-left screens by hand **[Heuristic]**.
- Automatic translation covers languages including Arabic, Chinese, Japanese, Korean, Thai, Vietnamese, Hindi, and Indonesian **[Roblox]** ([Automatic translations](https://create.roblox.com/docs/production/localization/automatic-translations)). Thai has no spaces between words, and CJK text can fall back to another face, so look at both on screen **[Heuristic]**.

## Numbers

- Roblox documents no compact or currency formatter. Write one formatter for the whole game: floor balances, never round them up; handle negatives and zero; switch suffixes at clean boundaries (so `999,950` never shows as `1000K`); show the exact value on the detail or confirm view **[Heuristic]**.
- `Translator:FormatByKey` formats numbers in localized strings with specifiers such as `{1:int}` and `{Amount:fixed}` **[Roblox]** ([Localize with scripting](https://create.roblox.com/docs/production/localization/localize-with-scripting)).

## Proof

1. Set `PreferredTextSize` to `Largest` and a pseudo-locale at `140` percent length together, then sweep the screens; no text may clip or overlap.
2. Feed fixtures through every label: an empty string, twenty `W` characters, `<font size="99">x</font>`, an emoji family sequence, Thai, Arabic, and `1e15`.
3. Type in every `TextBox` on a phone profile with the on-screen keyboard showing.
4. Confirm filtered text never appears before the server filter returns.
