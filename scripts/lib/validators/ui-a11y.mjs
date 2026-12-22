/**
 * Validates Roblox 2D UI specifications: touch targets, contrast, text sizing, localization,
 * gamepad focus, safe-area insets, world-space UI distance, Reduce Motion, and image size.
 */

import { invalidValue, readBoolean, readChoice, readNumber } from "./spec-values.mjs";

/** Touch targets in UI px: WCAG 2.2 AA 2.5.8 hard floor, Apple HIG floor, Material preferred size. */
const TOUCH_HARD_FLOOR = 24;
const TOUCH_FLOOR = 44;
const TOUCH_PREFERRED = 48;

/** WCAG 1.4.3 and XAG 102 contrast: 4.5:1 for text, 3:1 for large or inactive text. */
const TEXT_CONTRAST = 4.5;
const LARGE_CONTRAST = 3;
const MAX_CONTRAST = 21;

/** XAG 101 minimum glyph heights at 1080p; TextSize is larger than glyph height, so this only advises. */
const MIN_TEXT_SIZE = { mobile: 18, pc: 18, console: 26 };

/** Community-reported UI image downscale threshold; unverified in Roblox docs. */
const UI_IMAGE_CAP = 1024;

const PLATFORMS = ["all", "mobile", "console", "pc"];
const SCREEN_INSETS = ["coreuisafeinsets", "devicesafeinsets", "topbarsafeinsets", "none"];
const WORLD_UI = ["billboard", "surface"];

const KNOWN_FIELDS = [
  "platform", "textScaled", "hasTextSizeConstraint", "maxTextSize", "textSize", "width", "height",
  "hitTargetWidth", "hitTargetHeight", "targetGap", "interactive", "foreground", "background", "contrastRatio",
  "largeText", "inactive", "autoLocalize", "localizationExempt", "selectable", "hasFocusOrder", "ignoreGuiInset",
  "fullscreenBackdrop", "screenInsets", "worldUi", "maxDistance", "animates", "respectsReducedMotion", "imageSize",
];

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
 * Builds one finding object.
 */
function finding(code, severity, field, message, fix) {
  return { code, severity, field, message, fix };
}

function appliesToTouch(platform) {
  return platform === "mobile" || platform === "all";
}

function checkTextScaled(spec, findings) {
  const textScaled = readBoolean(spec, ["textScaled"], findings);
  const constrained = readBoolean(spec, ["hasTextSizeConstraint"], findings);
  const maxTextSize = readNumber(spec, ["maxTextSize"], findings, { min: 1 });
  if (textScaled === true && constrained !== true && maxTextSize === undefined) {
    findings.push(finding(
      "unbounded-text-scaled",
      "Advisory",
      "textScaled",
      "TextScaled is on without a UITextSizeConstraint, and TextScaled text ignores the player's PreferredTextSize.",
      "Prefer a fixed TextSize with AutomaticSize; for display text, add a UITextSizeConstraint with MinTextSize of at least 9.",
    ));
  }
}

function checkTextSize(spec, platform, findings) {
  const size = readNumber(spec, ["textSize"], findings, { min: 1 });
  if (size === undefined) return;
  const floors = platform === "all" ? Object.values(MIN_TEXT_SIZE) : [MIN_TEXT_SIZE[platform]];
  const floor = Math.max(...floors);
  if (size < floor) {
    findings.push(finding(
      "text-size-too-small",
      "Advisory",
      "textSize",
      `TextSize ${size} is below the ${floor}px XAG 101 glyph height target for ${platform} at 1080p.`,
      "Raise TextSize, and check the rendered glyph height on the smallest supported screen.",
    ));
  }
}

function checkTouchTarget(spec, platform, interactive, findings) {
  const width = readNumber(spec, ["width", "hitTargetWidth"], findings, { min: 0 });
  const height = readNumber(spec, ["height", "hitTargetHeight"], findings, { min: 0 });
  const gap = readNumber(spec, ["targetGap"], findings, { min: 0 });
  if (interactive === false || (width === undefined && height === undefined) || !appliesToTouch(platform)) return;
  const side = Math.min(width ?? Infinity, height ?? Infinity);
  if (side >= TOUCH_FLOOR) return;

  const spaced = gap !== undefined && side + gap >= TOUCH_HARD_FLOOR;
  const hard = side < TOUCH_HARD_FLOOR && !spaced;
  findings.push(finding(
    "touch-target-too-small",
    hard ? "Correctness" : "Advisory",
    "hitTarget",
    hard
      ? `Interactive target dimension ${side}px is below the ${TOUCH_HARD_FLOOR}px WCAG 2.2 minimum target size and is not spaced clear of its neighbors.`
      : `Interactive target dimension ${side}px is below the ${TOUCH_FLOOR}px touch floor.`,
    `Make the hit area at least ${TOUCH_FLOOR}x${TOUCH_FLOOR}px, ${TOUCH_PREFERRED}x${TOUCH_PREFERRED}px preferred, with about 8px between targets.`,
  ));
}

function checkContrast(spec, findings) {
  for (const field of ["foreground", "background"]) {
    if (spec[field] !== undefined && spec[field] !== null && parseHexColor(spec[field]) === null) {
      findings.push(invalidValue(field, spec[field], "a #RRGGBB or #RGB color"));
    }
  }
  const hasForeground = spec.foreground !== undefined && spec.foreground !== null;
  const hasBackground = spec.background !== undefined && spec.background !== null;
  if (hasForeground !== hasBackground) {
    findings.push(invalidValue(hasForeground ? "background" : "foreground", undefined, "a color paired with the other contrast color"));
  }

  const given = readNumber(spec, ["contrastRatio"], findings, { min: 1 });
  if (given !== undefined && given > MAX_CONTRAST) {
    findings.push(invalidValue("contrastRatio", given, `a ratio between 1 and ${MAX_CONTRAST}`));
  }
  const ratio = given !== undefined && given <= MAX_CONTRAST ? given : contrastRatio(spec.foreground, spec.background);
  const large = readBoolean(spec, ["largeText"], findings);
  const inactive = readBoolean(spec, ["inactive"], findings);
  if (ratio === null || ratio === undefined) return;

  const relaxed = large === true || inactive === true;
  const minimum = relaxed ? LARGE_CONTRAST : TEXT_CONTRAST;
  if (ratio < minimum) {
    const kind = inactive === true ? "inactive text (XAG 102)" : large === true ? "large text or icons (WCAG 1.4.3, 1.4.11)" : "normal text (WCAG 1.4.3)";
    findings.push(finding(
      "low-wcag-contrast",
      "Correctness",
      "contrastRatio",
      `Contrast ratio ${ratio}:1 is below the ${minimum}:1 threshold for ${kind}.`,
      `Adjust the foreground or background token to reach at least ${minimum}:1.`,
    ));
  }
}

function checkLocalization(spec, findings) {
  const autoLocalize = readBoolean(spec, ["autoLocalize"], findings);
  const exempt = readBoolean(spec, ["localizationExempt"], findings);
  if (autoLocalize === false && exempt !== true) {
    findings.push(finding(
      "autolocalize-disabled",
      "Advisory",
      "autoLocalize",
      "AutoLocalize is off on player-facing text without an exemption.",
      "Keep AutoLocalize on for translatable strings; turn it off only for numbers, usernames, and filtered player text.",
    ));
  }
}

function checkFocus(spec, platform, findings) {
  const selectable = readBoolean(spec, ["selectable"], findings);
  const focusOrder = readBoolean(spec, ["hasFocusOrder"], findings);
  if ((platform === "console" || platform === "all") && selectable === true && focusOrder === false) {
    findings.push(finding(
      "missing-gamepad-focus",
      "Advisory",
      "hasFocusOrder",
      "A selectable element relies on automatic gamepad navigation with no planned entry point or order.",
      "Set GuiService.SelectedObject when the screen opens, and wire NextSelection or a SelectionGroup where automatic navigation picks the wrong neighbor.",
    ));
  }
}

function checkInsets(spec, interactive, findings) {
  const ignoreInset = readBoolean(spec, ["ignoreGuiInset"], findings);
  const backdrop = readBoolean(spec, ["fullscreenBackdrop"], findings);
  if (ignoreInset === true && backdrop !== true) {
    findings.push(finding(
      "legacy-ignore-gui-inset",
      "Advisory",
      "ignoreGuiInset",
      "IgnoreGuiInset is on for a container that is not a full-screen backdrop.",
      "Use ScreenGui.ScreenInsets, CoreUISafeInsets for interactive UI, so controls clear notches and the top bar.",
    ));
  }

  const insets = readChoice(spec, "screenInsets", SCREEN_INSETS, undefined, findings);
  if (insets === "none" && interactive !== false && backdrop !== true) {
    findings.push(finding(
      "insets-none-interactive",
      "Correctness",
      "screenInsets",
      "ScreenInsets None lets interactive UI sit under device cutouts and the Roblox top bar.",
      "Use CoreUISafeInsets for interactive UI and keep None for non-interactive full-screen backgrounds.",
    ));
  }
}

function checkWorldUi(spec, findings) {
  const kind = readChoice(spec, "worldUi", WORLD_UI, undefined, findings);
  const distance = readNumber(spec, ["maxDistance"], findings, { min: 0 });
  if (kind === "billboard" && (distance === undefined || distance === 0)) {
    findings.push(finding(
      "world-ui-unbounded",
      "Advisory",
      "maxDistance",
      "A BillboardGui with MaxDistance 0 or unset draws at any distance, which clutters crowded scenes.",
      "Set MaxDistance to the farthest distance the label is useful at, unless it is a deliberate landmark.",
    ));
  }
}

function checkMotion(spec, findings) {
  const animates = readBoolean(spec, ["animates"], findings);
  const respects = readBoolean(spec, ["respectsReducedMotion"], findings);
  if (animates === true && respects === false) {
    findings.push(finding(
      "missing-reduced-motion",
      "Advisory",
      "respectsReducedMotion",
      "The element animates without checking GuiService.ReducedMotionEnabled.",
      "Snap to the end state or use a short fade when ReducedMotionEnabled is true, and listen for it changing.",
    ));
  }
}

function checkImage(spec, findings) {
  const size = readNumber(spec, ["imageSize"], findings, { min: 1 });
  if (size !== undefined && size > UI_IMAGE_CAP) {
    findings.push(finding(
      "ui-image-oversized",
      "Advisory",
      "imageSize",
      `UI image ${size}px exceeds ${UI_IMAGE_CAP}px, the size community reports say UI images are reduced to.`,
      "Author UI art at its display size, and test the uploaded result before relying on more detail.",
    ));
  }
}

/**
 * Validates a UI element or screen specification and returns structured accessibility findings.
 */
export function checkUiSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return {
      clean: false,
      count: 1,
      findings: [finding("invalid-spec", "Blocker", "spec", "UI spec must be an object.", "Pass an object with fields such as width, height, foreground, background, and screenInsets.")],
    };
  }

  const findings = [];
  if (!KNOWN_FIELDS.some((field) => spec[field] !== undefined && spec[field] !== null)) {
    findings.push(finding("nothing-to-check", "Advisory", "spec", "The spec has no recognized fields, so nothing was checked.", "Pass the measured values, for example width, height, foreground, background, and textSize."));
  }

  const platform = readChoice(spec, "platform", PLATFORMS, "all", findings) ?? "all";
  const interactive = readBoolean(spec, ["interactive"], findings);

  checkTextScaled(spec, findings);
  checkTextSize(spec, platform, findings);
  checkTouchTarget(spec, platform, interactive, findings);
  checkContrast(spec, findings);
  checkLocalization(spec, findings);
  checkFocus(spec, platform, findings);
  checkInsets(spec, interactive, findings);
  checkWorldUi(spec, findings);
  checkMotion(spec, findings);
  checkImage(spec, findings);

  return { clean: findings.length === 0, count: findings.length, findings };
}
