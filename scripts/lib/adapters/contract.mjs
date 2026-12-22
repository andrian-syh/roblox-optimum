/**
 * Capability-facet contract for harness adapters. Enforces SOLID interface segregation
 * with four optional facets (manifest, hook, subagent, mcp) and zero core coupling.
 */

export const ADAPTER_ID = /^[a-z0-9-]+$/;

/**
 * Validates that an adapter module exports an id matching its filename, name, and compile(),
 * and that its declared facets match what it implements.
 */
export function validateAdapter(adapter, fileName) {
  if (!adapter || typeof adapter !== "object" || Array.isArray(adapter)) {
    throw new Error(`${fileName}: adapter must export an object`);
  }
  if (typeof adapter.id !== "string" || !ADAPTER_ID.test(adapter.id)) {
    throw new Error(`${fileName}: field "id" must be kebab-case`);
  }
  const expected = fileName.replace(/\.mjs$/, "");
  if (adapter.id !== expected) {
    throw new Error(`${fileName}: id "${adapter.id}" must match the file name`);
  }
  if (typeof adapter.name !== "string" || adapter.name.trim() === "") {
    throw new Error(`${fileName}: field "name" is required`);
  }
  if (typeof adapter.compile !== "function") {
    throw new Error(`${fileName}: field "compile" must be a function`);
  }
  if (adapter.handleHook !== undefined && typeof adapter.handleHook !== "function") {
    throw new Error(`${fileName}: optional field "handleHook" must be a function`);
  }
  if (adapter.facets !== undefined) {
    if (!adapter.facets || typeof adapter.facets !== "object" || Array.isArray(adapter.facets)) {
      throw new Error(`${fileName}: optional field "facets" must be an object`);
    }
    for (const key of Object.keys(adapter.facets)) {
      if (!["manifest", "hook", "subagent", "mcp"].includes(key)) {
        throw new Error(`${fileName}: unknown facet "${key}"`);
      }
      if (typeof adapter.facets[key] !== "boolean") {
        throw new Error(`${fileName}: facet "${key}" must be true or false`);
      }
    }
    if (Boolean(adapter.facets.hook) !== (typeof adapter.handleHook === "function")) {
      throw new Error(`${fileName}: facet "hook" must be true exactly when the adapter exports handleHook`);
    }
  }
  return adapter;
}
