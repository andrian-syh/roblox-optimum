/**
 * Unit tests for 3D, avatar, and world asset spec validation: triangle caps, scale, textures,
 * mesh data, cages, collision fidelity, FACS poses, and asset URIs.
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
  const prop = (spec) => checkAssetSpec({ kind: "prop", ...spec }).findings[0];
  assert.deepEqual([prop({ triangles: 10001 }).code, prop({ triangles: 10001 }).severity], ["triangle-target-exceeded", "Advisory"]);
  assert.equal(prop({ triangles: 20000 }).severity, "Advisory");
  assert.deepEqual([prop({ triangles: 20001 }).code, prop({ triangles: 20001 }).severity], ["triangle-budget-exceeded", "Blocker"]);
  assert.equal(checkAssetSpec({ kind: "prop", textureSize: 1024 }).clean, true);
  assert.equal(prop({ textureSize: 2048 }).severity, "Advisory");
  assert.equal(checkAssetSpec({ kind: "accessory", textureSize: 2048 }).findings[0].severity, "Advisory");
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

test("Marketplace avatar textures, body part caps, and FACS poses follow the Roblox specs", () => {
  const first = (spec) => checkAssetSpec(spec).findings[0];
  assert.equal(checkAssetSpec({ kind: "accessory", marketplace: true, textureSize: 2048 }).findings[0].severity, "Advisory");
  assert.deepEqual([first({ kind: "accessory", marketplace: true, textureSize: 2049 }).code, first({ kind: "accessory", marketplace: true, textureSize: 2049 }).severity], ["marketplace-texture-too-large", "Blocker"]);
  assert.equal(checkAssetSpec({ kind: "body-part", bodyPart: "head", triangles: 4000 }).clean, true);
  assert.equal(checkAssetSpec({ kind: "body-part", bodyPart: "arm", triangles: 1248 }).clean, true);
  assert.equal(first({ kind: "body-part", bodyPart: "arm", triangles: 1249 }).code, "triangle-budget-exceeded");
  assert.equal(first({ kind: "body-part", bodyPart: "torso", triangles: 1751 }).code, "triangle-budget-exceeded");
  assert.equal(first({ kind: "body-part", triangles: 900 }).code, "missing-body-part");

  const poses = ["LeftEyeClosed", "RightEyeClosed", "EyesLookDown", "JawDrop", "Pucker", "LeftLipCornerPuller", "RightLipCornerPuller", "ChinRaiser", "ChinRaiserUpperLip", "LeftCheekRaiser", "RightCheekRaiser", "LeftInnerBrowRaiser", "RightInnerBrowRaiser", "LeftLipCornerDown", "RightLipCornerDown", "LeftLowerLipDepressor", "RightLowerLipDepressor"];
  assert.equal(checkAssetSpec({ kind: "body-part", bodyPart: "head", facsPoses: poses }).clean, true);
  const missing = first({ kind: "body-part", bodyPart: "head", facsPoses: poses.slice(1) });
  assert.deepEqual([missing.code, missing.severity], ["missing-facs-pose", "Blocker"]);
  assert.match(missing.message, /LeftEyeClosed/);
  assert.equal(first({ facsPoses: "JawDrop" }).code, "invalid-value");
});

test("mesh data fields catch extra materials, UV sets, bone influences, and DirectX normals", () => {
  const first = (spec) => checkAssetSpec({ kind: "prop", ...spec }).findings[0];
  assert.equal(checkAssetSpec({ kind: "prop", materialCount: 1, uvSetCount: 1, bonesPerVertex: 4, normalMapConvention: "OpenGL", alphaMode: "TintMask" }).clean, true);
  assert.equal(first({ materialCount: 2 }).code, "multiple-materials");
  assert.equal(first({ uvSetCount: 2 }).code, "multiple-uv-sets");
  assert.deepEqual([first({ bonesPerVertex: 5 }).code, first({ bonesPerVertex: 5 }).severity], ["too-many-bone-influences", "Blocker"]);
  assert.equal(first({ normalMapConvention: "DirectX" }).code, "directx-normal-map");
  assert.equal(first({ alphaMode: "Cutout" }).code, "invalid-value");
});

test("collision, cage, and URI inputs reject strings that only look valid", () => {
  const codes = (spec) => checkAssetSpec(spec).findings.map((f) => f.code);
  assert.deepEqual(codes({ kind: "layered-clothing", innerCage: "false", outerCage: true }), ["invalid-value"]);
  assert.ok(codes({ kind: "layered-clothing", innerCage: true, outerCage: false }).includes("missing-clothing-cage"));
  assert.deepEqual(codes({ collisionFidelity: "scalable" }), ["removed-collision-fidelity"]);
  assert.deepEqual(codes({ collisionFidelity: "Banana" }), ["invalid-value"]);
  assert.deepEqual(codes({ collisionFidelity: "PreciseConvexDecomposition", dynamic: "false" }), ["invalid-value"]);
  assert.deepEqual(codes({ collisionFidelity: "PreciseConvexDecomposition", dynamic: false }), []);
  assert.deepEqual(codes({ assetIds: "rbxassetid://1" }), ["invalid-value"]);
  assert.deepEqual(codes({ assetIds: ["http://example.com/a.png"] }), ["invalid-asset-uri"]);
  assert.deepEqual(codes({ scaleUnit: 5 }), ["invalid-value"]);
  assert.deepEqual(codes({ triangles: 12.5 }), ["invalid-triangle-count"]);
  assert.deepEqual(codes({}), ["nothing-to-check"]);
});

test("a misspelled field or a spec with only context never passes as clean", () => {
  const codes = (spec) => checkAssetSpec(spec).findings.map((f) => f.code);
  assert.deepEqual(codes({ kind: "prop", triangels: 99999 }), ["unknown-field", "nothing-to-check"]);
  assert.deepEqual(codes({ kind: "prop", textureSize: 512, triangels: 99999 }), ["unknown-field"]);
  assert.match(checkAssetSpec({ triangles: 10, triangels: 1 }).findings[0].message, /triangels/);
  assert.equal(checkAssetSpec({ triangles: 10, triangels: 1 }).findings[0].severity, "Advisory");
  for (const spec of [{ kind: "prop" }, { kind: "body-part", bodyPart: "arm" }, { marketplace: true }, { dynamic: true }]) {
    assert.deepEqual(codes(spec), ["nothing-to-check"], JSON.stringify(spec));
  }
  assert.deepEqual(codes({ kind: "prop", triangleCount: 100, pbrMaxSize: 512, note: null }), []);
});

test("open geometry is reported from a measured edge count", () => {
  const first = (edges) => checkAssetSpec({ kind: "prop", nonManifoldEdges: edges }).findings[0];
  assert.equal(checkAssetSpec({ kind: "prop", nonManifoldEdges: 0 }).clean, true);
  assert.deepEqual([first(1).code, first(1).severity], ["open-geometry", "Correctness"]);
  assert.match(first(16).message, /16 edges/);
  for (const bad of ["0", -1, 1.5, Number.NaN]) assert.equal(first(bad).code, "invalid-value", String(bad));
});

test("faults in the shape are reported from the counts of roblox_mesh.py", () => {
  const clean = { kind: "prop", uvOverflow: 0, floatingShells: 0, insideOutShells: 0, flickeringFaces: 0 };
  assert.equal(checkAssetSpec(clean).clean, true);
  const codes = checkAssetSpec({ kind: "prop", uvOverflow: 0.5, floatingShells: 2, insideOutShells: 1, flickeringFaces: 3 }).findings.map(({ code }) => code);
  assert.deepEqual(codes, ["uvs-outside-texture", "floating-shells", "inside-out-shells", "flickering-faces"]);
});
