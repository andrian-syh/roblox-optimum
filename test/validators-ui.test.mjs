/**
 * Unit tests for 2D UI and accessibility specification validation (TextScaled constraints,
 * 44 px mobile touch floor with a 24 px hard floor, WCAG contrast, AutoLocalize, gamepad focus, ScreenInsets).
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { checkUiSpec, contrastRatio } from "../scripts/lib/validators/ui-a11y.mjs";

test("computes WCAG relative contrast ratio accurately", () => {
  assert.equal(contrastRatio("#FFFFFF", "#000000"), 21);
  assert.ok(contrastRatio("#777777", "#FFFFFF") < 4.5);
});

test("passes accessible mobile and console UI spec", () => {
  const res = checkUiSpec({
    platform: "all",
    textScaled: true,
    hasTextSizeConstraint: true,
    width: 64,
    height: 48,
    foreground: "#FFFFFF",
    background: "#1A1A2E",
    autoLocalize: true,
    selectable: true,
    hasFocusOrder: true,
    ignoreGuiInset: false,
  });
  assert.equal(res.clean, true);
  assert.equal(res.count, 0);
});

test("flags unbounded TextScaled, undersized mobile targets, low contrast, and focus gaps", () => {
  const res = checkUiSpec({
    platform: "all",
    textScaled: true,
    width: 32,
    height: 32,
    foreground: "#999999",
    background: "#AAAAAA",
    autoLocalize: false,
    selectable: true,
    hasFocusOrder: false,
    ignoreGuiInset: true,
  });
  assert.equal(res.clean, false);
  const codes = new Set(res.findings.map((f) => f.code));
  assert.ok(codes.has("unbounded-text-scaled"));
  assert.ok(codes.has("touch-target-too-small"));
  assert.ok(codes.has("low-wcag-contrast"));
  assert.ok(codes.has("autolocalize-disabled"));
  assert.ok(codes.has("missing-gamepad-focus"));
  assert.ok(codes.has("legacy-ignore-gui-inset"));
});

test("checks boundary touch targets, large-text contrast, and invalid specs", () => {
  assert.equal(checkUiSpec(null).findings[0].code, "invalid-spec");
  assert.equal(checkUiSpec([]).findings[0].code, "invalid-spec");
  assert.equal(checkUiSpec({ platform: "mobile", width: 44, height: 48 }).clean, true);
  const touch = (side) => checkUiSpec({ platform: "mobile", width: side, height: 48 }).findings[0];
  assert.deepEqual([touch(43).code, touch(43).severity], ["touch-target-too-small", "Advisory"]);
  assert.equal(touch(24).severity, "Advisory");
  assert.equal(touch(23).severity, "Correctness");
  assert.equal(checkUiSpec({ platform: "pc", width: 20, height: 20 }).clean, true);
  assert.equal(checkUiSpec({ contrastRatio: 3.0, largeText: true }).clean, true);
  assert.equal(checkUiSpec({ contrastRatio: 2.99, largeText: true }).findings[0].code, "low-wcag-contrast");
  assert.equal(checkUiSpec({ ignoreGuiInset: true, fullscreenBackdrop: true }).clean, true);
});

test("present but unusable UI values are reported instead of passing as clean", () => {
  const nanWidth = checkUiSpec({ width: Number.NaN, height: 10, platform: "mobile" });
  assert.ok(nanWidth.findings.some((f) => f.code === "invalid-value" && f.field === "width"));
  assert.ok(nanWidth.findings.some((f) => f.code === "touch-target-too-small"), "the valid height is still checked");

  const nanRatio = checkUiSpec({ contrastRatio: Number.NaN, foreground: "#000000", background: "#000000" });
  assert.ok(nanRatio.findings.some((f) => f.code === "low-wcag-contrast"), "real colors decide when the ratio is unusable");

  assert.ok(checkUiSpec({ foreground: "red", background: "#fff" }).findings.some((f) => f.field === "foreground"));
  assert.ok(checkUiSpec({ foreground: "#fff", background: "#fff" }).findings.some((f) => f.code === "low-wcag-contrast"), "#RGB colors are parsed");
  assert.equal(checkUiSpec({ foreground: "#000", background: "#fff" }).clean, true);
});

test("UI inputs reject strings that only look valid and report empty specs", () => {
  const codes = (spec) => checkUiSpec(spec).findings.map((f) => f.code);
  assert.deepEqual(codes({ textScaled: "true" }), ["invalid-value"]);
  assert.deepEqual(codes({ platform: "phone", textSize: 30 }), ["invalid-value"]);
  assert.deepEqual(codes({ ignoreGuiInset: "true" }), ["invalid-value"]);
  assert.deepEqual(codes({ largeText: "false", contrastRatio: 4.6 }), ["invalid-value"]);
  assert.deepEqual(codes({ contrastRatio: 25 }), ["invalid-value"]);
  assert.deepEqual(codes({ foreground: "#000000" }), ["invalid-value"]);
  assert.deepEqual(codes({}), ["nothing-to-check"]);
});

test("insets, inactive text, spacing, and heuristic severities follow their sources", () => {
  const first = (spec) => checkUiSpec(spec).findings[0];
  assert.deepEqual([first({ screenInsets: "None" }).code, first({ screenInsets: "None" }).severity], ["insets-none-interactive", "Correctness"]);
  assert.equal(checkUiSpec({ screenInsets: "None", interactive: false }).clean, true);
  assert.equal(checkUiSpec({ screenInsets: "CoreUISafeInsets" }).clean, true);
  assert.equal(checkUiSpec({ contrastRatio: 3.2, inactive: true }).clean, true);
  assert.equal(first({ contrastRatio: 3.2 }).code, "low-wcag-contrast");
  assert.equal(first({ platform: "mobile", width: 20, height: 20, targetGap: 4 }).severity, "Advisory");
  assert.equal(first({ platform: "mobile", width: 20, height: 20, targetGap: 3 }).severity, "Correctness");
  assert.equal(first({ platform: "console", selectable: true, hasFocusOrder: false }).severity, "Advisory");
  assert.equal(first({ textScaled: true }).severity, "Advisory");
});

test("advisory rules for text size, world UI, motion, and image size fire only on explicit fields", () => {
  const first = (spec) => checkUiSpec(spec).findings[0];
  assert.equal(checkUiSpec({ platform: "mobile", textSize: 18 }).clean, true);
  assert.deepEqual([first({ platform: "mobile", textSize: 17 }).code, first({ platform: "mobile", textSize: 17 }).severity], ["text-size-too-small", "Advisory"]);
  assert.equal(checkUiSpec({ platform: "console", textSize: 26 }).clean, true);
  assert.equal(first({ platform: "console", textSize: 25 }).code, "text-size-too-small");
  assert.equal(first({ worldUi: "billboard" }).code, "world-ui-unbounded");
  assert.equal(checkUiSpec({ worldUi: "billboard", maxDistance: 80 }).clean, true);
  assert.equal(checkUiSpec({ worldUi: "surface" }).clean, true);
  assert.equal(first({ animates: true, respectsReducedMotion: false }).code, "missing-reduced-motion");
  assert.equal(checkUiSpec({ animates: true }).clean, true);
  assert.equal(checkUiSpec({ imageSize: 1024 }).clean, true);
  assert.deepEqual([first({ imageSize: 1025 }).code, first({ imageSize: 1025 }).severity], ["ui-image-oversized", "Advisory"]);
});

test("a misspelled UI field or a spec with only context never passes as clean", () => {
  const codes = (spec) => checkUiSpec(spec).findings.map((f) => f.code);
  assert.deepEqual(codes({ platform: "mobile", widht: 10 }), ["unknown-field", "nothing-to-check"]);
  assert.deepEqual(codes({ width: 48, heigth: 10 }), ["unknown-field"]);
  for (const spec of [{ platform: "mobile" }, { largeText: true }, { targetGap: 8 }, { maxDistance: 80 }, { respectsReducedMotion: false }]) {
    assert.deepEqual(codes(spec), ["nothing-to-check"], JSON.stringify(spec));
  }
  assert.deepEqual(codes({ hitTargetWidth: 48, hitTargetHeight: 48 }), []);
});
