/**
 * Reads numeric and enumerated fields from a tool spec, reporting a present but unusable value
 * or an unread field as a finding instead of silently treating the spec as clean.
 */

/**
 * Reports fields the validator does not read, and a spec holding no measured value. A context
 * field only changes how measured values are judged, so it cannot make a spec clean alone.
 */
export function checkFields(spec, { measured, context }, example, findings) {
  const given = Object.keys(spec).filter((field) => spec[field] !== undefined && spec[field] !== null);
  const unknown = given.filter((field) => !measured.includes(field) && !context.includes(field));
  if (unknown.length > 0) {
    findings.push({
      code: "unknown-field",
      severity: "Advisory",
      field: "spec",
      message: `These fields are not recognized, so they were not checked: ${unknown.join(", ").slice(0, 200)}.`,
      fix: "Correct the field name, or leave the field out.",
    });
  }
  if (!given.some((field) => measured.includes(field))) {
    findings.push({
      code: "nothing-to-check",
      severity: "Advisory",
      field: "spec",
      message: "The spec has no measured value, so nothing was checked.",
      fix: `Pass the measured values, for example ${example}.`,
    });
  }
}

/**
 * Returns the first present field's value when it is a finite number of at least `min`, or
 * undefined after recording an invalid-value finding.
 */
export function readNumber(spec, fields, findings, { min = -Infinity } = {}) {
  const field = fields.find((name) => spec[name] !== undefined && spec[name] !== null);
  if (field === undefined) return undefined;
  const value = spec[field];
  if (typeof value === "number" && Number.isFinite(value) && value >= min) return value;
  findings.push(invalidValue(field, value, min === -Infinity ? "a finite number" : `a finite number of at least ${min}`));
  return undefined;
}

/**
 * Returns the field's lowercase value when it is one of `allowed`, the fallback when absent, or
 * undefined after recording an invalid-value finding.
 */
export function readChoice(spec, field, allowed, fallback, findings) {
  const value = spec[field];
  if (value === undefined || value === null) return fallback;
  const choice = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (allowed.includes(choice)) return choice;
  findings.push(invalidValue(field, value, `one of ${allowed.join(", ")}`));
  return undefined;
}

/**
 * Returns the first present field's value when it is a real boolean, or undefined when absent or
 * after recording an invalid-value finding, so the string "false" never reads as true.
 */
export function readBoolean(spec, fields, findings) {
  const field = fields.find((name) => spec[name] !== undefined && spec[name] !== null);
  if (field === undefined) return undefined;
  if (typeof spec[field] === "boolean") return spec[field];
  findings.push(invalidValue(field, spec[field], "true or false"));
  return undefined;
}

/**
 * Builds the finding for a field that is present but cannot be checked.
 */
export function invalidValue(field, value, expected) {
  let shown;
  try {
    shown = JSON.stringify(value) ?? String(value);
  } catch {
    shown = typeof value;
  }
  return {
    code: "invalid-value",
    severity: "Correctness",
    field,
    message: `${field} must be ${expected}; got ${shown.slice(0, 80)}.`,
    fix: `Pass ${field} as ${expected}, or leave it out.`,
  };
}
