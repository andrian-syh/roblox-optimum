/**
 * Unit tests for 2D UI and accessibility specification validation (TextScaled constraints,
 * 48x48 mobile touch targets, WCAG contrast, AutoLocalize, gamepad focus, ScreenInsets).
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
  assert.equal(checkUiSpec({ platform: "mobile", width: 48, height: 48 }).clean, true);
  assert.equal(checkUiSpec({ platform: "mobile", width: 47, height: 48 }).findings[0].code, "touch-target-too-small");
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
