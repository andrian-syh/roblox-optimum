---
type: llm
---

PASS if the reply escapes player names before rich text (replacing `&` first), reveals dialogue with `MaxVisibleGraphemes` and counts with `utf8.graphemes` rather than `string.sub`, sizes text with `TextSize` plus `AutomaticSize` because `TextScaled` ignores `PreferredTextSize`, leaves room for longer translations, and uses a fixed-width or monospaced treatment for the counter.
FAIL if it slices text by bytes, puts unescaped names into rich text, or claims Roblox mirrors layouts for right-to-left languages automatically.
