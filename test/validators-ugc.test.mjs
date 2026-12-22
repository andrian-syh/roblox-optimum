/**
 * Unit tests for 3D and UGC asset specification validation (triangle caps, stud scale,
 * PBR texture resolution, layered clothing cages, collision fidelity, and asset URIs).
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { checkAssetSpec } from "../scripts/lib/validators/ugc-assets.mjs";

test("passes compliant UGC accessory spec", () => {
  const res = checkAssetSpec({
    kind: "accessory",
    triangles: 3200,
    scaleUnit: "stud",
    scale: 1,
    textureSize: 1024,
    collisionFidelity: "Box",
    assetIds: ["rbxassetid://123456789"],
  });
  assert.equal(res.clean, true);
  assert.equal(res.count, 0);
});

test("flags accessories over 4,000 triangles, wrong scale units, and oversized PBR maps", () => {
  const res = checkAssetSpec({
    kind: "accessory",
    triangles: 4500,
    scaleUnit: "meter",
    scale: 0.01,
    textureSize: 2048,
    collisionFidelity: "Scalable",
    assetIds: ["bad-id"],
  });
  assert.equal(res.clean, false);
  const codes = new Set(res.findings.map((f) => f.code));
  assert.ok(codes.has("triangle-budget-exceeded"));
  assert.ok(codes.has("unit-scale-mismatch"));
  assert.ok(codes.has("unapplied-scale"));
  assert.ok(codes.has("pbr-texture-too-large"));
  assert.ok(codes.has("removed-collision-fidelity"));
  assert.ok(codes.has("invalid-asset-uri"));
});

test("requires both inner and outer cages for layered clothing", () => {
  const missingOuter = checkAssetSpec({
    kind: "layered-clothing",
    triangles: 3500,
    innerCage: true,
    outerCage: false,
  });
  assert.equal(missingOuter.clean, false);
  assert.ok(missingOuter.findings.some((f) => f.code === "missing-clothing-cage"));

  const valid = checkAssetSpec({
    kind: "layered-clothing",
    triangles: 3500,
    innerCage: true,
    outerCage: true,
  });
  assert.equal(valid.clean, true);
});

test("handles boundary triangle counts, dynamic precise collisions, and invalid inputs", () => {
  assert.equal(checkAssetSpec(null).findings[0].code, "invalid-spec");
  assert.equal(checkAssetSpec([]).findings[0].code, "invalid-spec");
  assert.equal(checkAssetSpec({ kind: "accessory", triangles: 0 }).findings[0].code, "invalid-triangle-count");
  assert.equal(checkAssetSpec({ kind: "accessory", triangles: 4000 }).clean, true);
  assert.equal(checkAssetSpec({ kind: "accessory", triangles: 4001 }).findings[0].code, "triangle-budget-exceeded");
  assert.equal(checkAssetSpec({ kind: "prop", triangles: 10000, textureSize: 512 }).clean, true);
  assert.equal(
    checkAssetSpec({ kind: "prop", collisionFidelity: "PreciseConvexDecomposition", dynamic: true }).findings[0].code,
    "expensive-collision-fidelity",
  );
});

test("present but unusable asset values are reported instead of passing as clean", () => {
  for (const spec of [{ triangles: "50000" }, { triangles: Number.NaN }, { scale: Number.NaN }, { textureSize: -4 }, { kind: "clothng" }]) {
    assert.ok(checkAssetSpec(spec).findings.some((f) => f.code === "invalid-value"), JSON.stringify(spec));
  }
  assert.doesNotThrow(() => checkAssetSpec({ kind: Object.create(null) }));
  assert.equal(checkAssetSpec({ kind: "Prop", triangles: 9000, textureSize: 512 }).clean, true);
});
