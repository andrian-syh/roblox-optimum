/**
 * Validates Roblox 2D UI and accessibility specifications against WCAG contrast ratios,
 * minimum touch target sizes, TextScaled bounds, AutoLocalize, gamepad focus, and ScreenInsets.
 */

import { invalidValue, readNumber } from "./spec-values.mjs";

function parseHexColor(hex) {
  if (typeof hex !== "string") return null;
  const short = hex.trim().replace(/^#/, "");
  const clean = /^[0-9a-f]{3}$/i.test(short) ? [...short].map((c) => c + c).join("") : short;
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance([r, g, b]) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Computes the WCAG 2.1 contrast ratio between two hex colors (#RRGGBB or #RGB), or returns null.
 */
export function contrastRatio(foregroundHex, backgroundHex) {
  const fg = parseHexColor(foregroundHex);
  const bg = parseHexColor(backgroundHex);
  if (!fg || !bg) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Validates a UI element or screen specification and returns structured accessibility findings.
 */
export function checkUiSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return {
      clean: false,
      count: 1,
      findings: [{ code: "invalid-spec", severity: "Blocker", field: "spec", message: "UI spec must be an object.", fix: "Pass an object describing textScaled, hitTarget, colors, autoLocalize, gamepad, and screenInsets." }],
    };
  }

  const findings = [];
  const platform = String(spec.platform ?? "all").toLowerCase();

  if (spec.textScaled === true && spec.hasTextSizeConstraint !== true && !(typeof spec.maxTextSize === "number" && spec.maxTextSize > 0)) {
    findings.push({
      code: "unbounded-text-scaled",
      severity: "Correctness",
      field: "textScaled",
      message: "TextScaled is enabled without a UITextSizeConstraint.",
      fix: "Add a UITextSizeConstraint with MinTextSize and MaxTextSize so headlines never overflow or shrink unreadable.",
    });
  }

  const targetW = readNumber(spec, ["width", "hitTargetWidth"], findings, { min: 0 });
  const targetH = readNumber(spec, ["height", "hitTargetHeight"], findings, { min: 0 });
  if (spec.interactive !== false && (targetW !== undefined || targetH !== undefined)) {
    const minDim = Math.min(targetW ?? Infinity, targetH ?? Infinity);
    if (minDim < 48 && (platform === "mobile" || platform === "all")) {
      findings.push({
        code: "touch-target-too-small",
        severity: "Correctness",
        field: "hitTarget",
        message: `Interactive target dimension ${minDim}px is smaller than the 48x48 minimum mobile touch target.`,
        fix: "Increase button or hit-box dimensions to at least 48x48dp on touch devices.",
      });
    }
  }

  for (const field of ["foreground", "background"]) {
    if (spec[field] !== undefined && spec[field] !== null && parseHexColor(spec[field]) === null) {
      findings.push(invalidValue(field, spec[field], "a #RRGGBB or #RGB color"));
    }
  }
  const ratio = readNumber(spec, ["contrastRatio"], findings, { min: 1 }) ?? contrastRatio(spec.foreground, spec.background);
  if (ratio !== null) {
    const minRatio = spec.largeText ? 3.0 : 4.5;
    if (ratio < minRatio) {
      findings.push({
        code: "low-wcag-contrast",
        severity: "Correctness",
        field: "contrastRatio",
        message: `Contrast ratio ${ratio}:1 is below the WCAG ${minRatio}:1 threshold (${spec.largeText ? "large text/icon" : "normal text"}).`,
        fix: `Adjust foreground or background color tokens to achieve at least ${minRatio}:1 contrast.`,
      });
    }
  }

  if (spec.autoLocalize === false && spec.localizationExempt !== true) {
    findings.push({
      code: "autolocalize-disabled",
      severity: "Advisory",
      field: "autoLocalize",
      message: "AutoLocalize is disabled on user-facing text without an exemption.",
      fix: "Keep AutoLocalize enabled for translatable strings and reserve false for numeric counters or usernames.",
    });
  }

  if ((platform === "console" || platform === "all") && spec.selectable === true && spec.hasFocusOrder === false) {
    findings.push({
      code: "missing-gamepad-focus",
      severity: "Correctness",
      field: "hasFocusOrder",
      message: "Selectable element on console lacks explicit gamepad navigation focus order.",
      fix: "Wire NextSelectionUp/Down/Left/Right or GuiService.SelectedObject entry points.",
    });
  }

  if (spec.ignoreGuiInset === true && spec.fullscreenBackdrop !== true) {
    findings.push({
      code: "legacy-ignore-gui-inset",
      severity: "Advisory",
      field: "ignoreGuiInset",
      message: "IgnoreGuiInset is enabled on a HUD container instead of ScreenInsets.",
      fix: "Use ScreenGui.ScreenInsets (CoreUISafeInsets or DeviceSafeInsets) so HUD controls clear notches and topbar chrome.",
    });
  }

  return {
    clean: findings.length === 0,
    count: findings.length,
    findings,
  };
}
