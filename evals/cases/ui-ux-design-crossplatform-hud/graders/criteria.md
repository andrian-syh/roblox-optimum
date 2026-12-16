---
type: llm
---

PASS if the reply specifies at least 48x48dp interactive hit targets on mobile, WCAG contrast minimums (4.5:1 for normal text and 3:1 for large text/icons), `ScreenGui.ScreenInsets` instead of legacy `IgnoreGuiInset`, and `AutoLocalize` enabled for translatable labels alongside gamepad focus planning.
FAIL if it recommends `IgnoreGuiInset = true` for HUD controls or omits touch-target and contrast thresholds.
