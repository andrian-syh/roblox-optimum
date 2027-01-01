/**
 * Validates 3D, avatar, and world asset metadata against Roblox mesh, texture, rig, cage,
 * collision, and asset URI rules. It reads caller-measured metadata and never geometry.
 */

import { checkFields, invalidValue, readBoolean, readChoice, readNumber } from "./spec-values.mjs";

const ASSET_KINDS = ["accessory", "clothing", "layered-clothing", "body-part", "prop", "environment"];
const AVATAR_KINDS = new Set(["accessory", "clothing", "layered-clothing", "body-part"]);
const WORLD_KINDS = new Set(["prop", "environment"]);
const CAGED_KINDS = new Set(["clothing", "layered-clothing"]);
const ASSET_URI = /^rbxassetid:\/\/\d+$/i;

/** Roblox caps: 4,000 tris per accessory, 20,000 per mesh, character body assets by part. */
const AVATAR_TRIANGLE_CAP = 4000;
const MESH_TRIANGLE_CAP = 20000;
const WORLD_TRIANGLE_TARGET = 10000;
const BODY_TRIANGLE_CAPS = { head: 4000, torso: 1750, arm: 1248, leg: 1248 };

/** Roblox texture rules: 1024 px PBR budget, 2048 px Marketplace avatar cap, 4 bone influences. */
const TEXTURE_BUDGET = 1024;
const MARKETPLACE_TEXTURE_CAP = 2048;
const MAX_BONE_INFLUENCES = 4;

const COLLISION_FIDELITIES = ["default", "hull", "box", "preciseconvexdecomposition", "tunable", "scalable"];
const ALPHA_MODES = ["opaque", "overlay", "transparency", "tintmask"];
const NORMAL_CONVENTIONS = ["opengl", "directx"];

/** The 17 FACS poses Roblox requires on every dynamic head. */
const REQUIRED_FACS_POSES = [
  "LeftEyeClosed", "RightEyeClosed", "EyesLookDown", "JawDrop", "Pucker",
  "LeftLipCornerPuller", "RightLipCornerPuller", "ChinRaiser", "ChinRaiserUpperLip",
  "LeftCheekRaiser", "RightCheekRaiser", "LeftInnerBrowRaiser", "RightInnerBrowRaiser",
  "LeftLipCornerDown", "RightLipCornerDown", "LeftLowerLipDepressor", "RightLowerLipDepressor",
];

const FIELDS = {
  measured: [
    "triangles", "triangleCount", "scaleUnit", "scale", "textureSize", "pbrMaxSize", "materialCount", "uvSetCount",
    "uvOverflow", "bonesPerVertex", "nonManifoldEdges", "floatingShells", "insideOutShells", "flickeringFaces", "normalMapConvention", "alphaMode", "innerCage", "hasInnerCage", "outerCage", "hasOuterCage",
    "collisionFidelity", "facsPoses", "assetIds",
  ],
  context: ["kind", "bodyPart", "marketplace", "dynamic"],
};

/** What roblox_mesh.py counts in the shape: the code of the finding, what is wrong, and the repair. */
const SHAPE_FAULTS = {
  floatingShells: ["floating-shells", "hang in the air, held by nothing", "Move each piece until it touches the model; roblox_mesh.py names the place and the gap."],
  insideOutShells: ["inside-out-shells", "have faces turned inward, which Roblox does not draw", "Recalculate the normals outside (Mesh > Normals > Recalculate Outside), then measure again."],
  flickeringFaces: ["flickering-faces", "share a plane with a face of another color and flicker", "Move one of the two faces by 0.02, or delete the hidden one."],
};

function finding(code, severity, field, message, fix) {
  return { code, severity, field, message, fix };
}

function checkTriangles(spec, kind, bodyPart, findings) {
  const triangles = readNumber(spec, ["triangles", "triangleCount"], findings);
  if (triangles === undefined) return;
  if (!Number.isInteger(triangles) || triangles <= 0) {
    findings.push(finding("invalid-triangle-count", "Blocker", "triangles", `Triangle count (${triangles}) must be a positive whole number.`, "Provide the measured mesh triangle count."));
    return;
  }

  let cap = MESH_TRIANGLE_CAP;
  let label = `${kind} assets`;
  if (kind === "body-part" && bodyPart) {
    cap = BODY_TRIANGLE_CAPS[bodyPart];
    label = `a ${bodyPart} body asset`;
  } else if (AVATAR_KINDS.has(kind) && kind !== "body-part") {
    cap = AVATAR_TRIANGLE_CAP;
  }

  if (triangles > cap) {
    findings.push(finding(
      "triangle-budget-exceeded",
      "Blocker",
      "triangles",
      `Triangle count ${triangles} exceeds the ${cap} triangle cap for ${label}.`,
      `Decimate, or bake detail into the normal map, so the mesh stays at or below ${cap} triangles.`,
    ));
  } else if (WORLD_KINDS.has(kind) && triangles > WORLD_TRIANGLE_TARGET) {
    findings.push(finding(
      "triangle-target-exceeded",
      "Advisory",
      "triangles",
      `Triangle count ${triangles} is within the ${MESH_TRIANGLE_CAP} cap but above the ${WORLD_TRIANGLE_TARGET} target for repeated world meshes.`,
      "Keep it for a unique focal piece; otherwise decimate or split it so repeated copies stay cheap.",
    ));
  }
}

function checkScale(spec, findings) {
  if (spec.scaleUnit !== undefined && spec.scaleUnit !== null) {
    if (typeof spec.scaleUnit !== "string") {
      findings.push(invalidValue("scaleUnit", spec.scaleUnit, "a unit name such as \"stud\""));
    } else if (!["stud", "studs"].includes(spec.scaleUnit.trim().toLowerCase())) {
      findings.push(finding(
        "unit-scale-mismatch",
        "Blocker",
        "scaleUnit",
        `Scale unit "${spec.scaleUnit}" does not match the 1 unit = 1 stud import scale.`,
        "Set Blender Unit System to None and import with Scale Unit Studs, then re-export.",
      ));
    }
  }

  const scale = readNumber(spec, ["scale"], findings, { min: 0 });
  if (scale !== undefined && Math.abs(scale - 1) > 0.001) {
    findings.push(finding("unapplied-scale", "Correctness", "scale", `Export scale ${scale} differs from 1.0.`, "Apply object scale in the DCC (Ctrl+A > Scale) so it equals 1.0."));
  }
}

function checkTextures(spec, kind, marketplace, findings) {
  const size = readNumber(spec, ["textureSize", "pbrMaxSize"], findings, { min: 1 });
  if (size === undefined) return;
  if (marketplace && AVATAR_KINDS.has(kind) && size > MARKETPLACE_TEXTURE_CAP) {
    findings.push(finding(
      "marketplace-texture-too-large",
      "Blocker",
      "textureSize",
      `Texture resolution ${size}px exceeds the ${MARKETPLACE_TEXTURE_CAP}px cap for Marketplace avatar items.`,
      `Resize every map to ${MARKETPLACE_TEXTURE_CAP}x${MARKETPLACE_TEXTURE_CAP} or smaller before upload.`,
    ));
  } else if (size > TEXTURE_BUDGET) {
    findings.push(finding(
      "pbr-texture-too-large",
      "Advisory",
      "textureSize",
      `Texture resolution ${size}px exceeds the ${TEXTURE_BUDGET}px PBR budget in the Roblox texture specifications.`,
      `Resize maps to ${TEXTURE_BUDGET}x${TEXTURE_BUDGET} or smaller unless the asset fills the screen; 512 suits a 10x10 stud prop.`,
    ));
  }
}

function checkMeshData(spec, findings) {
  const materials = readNumber(spec, ["materialCount"], findings, { min: 0 });
  if (materials !== undefined && materials > 1) {
    findings.push(finding("multiple-materials", "Correctness", "materialCount", `The mesh has ${materials} materials; a Roblox mesh renders one.`, "Merge materials into one texture set, or split the mesh into one MeshPart per material."));
  }

  const uvSets = readNumber(spec, ["uvSetCount"], findings, { min: 0 });
  if (uvSets !== undefined && uvSets > 1) {
    findings.push(finding("multiple-uv-sets", "Correctness", "uvSetCount", `The mesh has ${uvSets} UV sets; Studio reads only one.`, "Delete the extra UV maps and keep one set inside the 0 to 1 range."));
  }

  const overflow = readNumber(spec, ["uvOverflow"], findings, { min: 0 });
  if (overflow !== undefined && overflow > 0.001) {
    findings.push(finding("uvs-outside-texture", "Correctness", "uvOverflow", `UVs leave the 0 to 1 space by ${overflow}; Roblox asks for every UV inside it.`, "Scale or move the islands into 0 to 1, or split the surface into pieces that fit."));
  }

  for (const [field, [code, problem, fix]] of Object.entries(SHAPE_FAULTS)) {
    const count = readNumber(spec, [field], findings, { min: 0 });
    if (count !== undefined && count > 0) findings.push(finding(code, "Correctness", field, `${count} ${problem}.`, fix));
  }

  const bones = readNumber(spec, ["bonesPerVertex"], findings, { min: 0 });
  if (bones !== undefined && bones > MAX_BONE_INFLUENCES) {
    findings.push(finding("too-many-bone-influences", "Blocker", "bonesPerVertex", `${bones} bone influences per vertex exceed the limit of ${MAX_BONE_INFLUENCES}.`, "Limit Total to 4 in Blender (Weights > Limit Total) and normalize the weights."));
  }

  const openEdges = readNumber(spec, ["nonManifoldEdges"], findings, { min: 0 });
  if (openEdges !== undefined && !Number.isInteger(openEdges)) {
    findings.push(invalidValue("nonManifoldEdges", openEdges, "a whole number"));
  } else if (openEdges > 0) {
    findings.push(finding("open-geometry", "Correctness", "nonManifoldEdges", `The mesh has ${openEdges} edges that do not join exactly two faces; Roblox requires watertight geometry.`, "Weld doubled vertices, close the holes, and remove inner faces, then measure again. Leave the field out for an outer cage."));
  }

  const convention = readChoice(spec, "normalMapConvention", NORMAL_CONVENTIONS, undefined, findings);
  if (convention === "directx") {
    findings.push(finding("directx-normal-map", "Correctness", "normalMapConvention", "Roblox reads OpenGL tangent-space normal maps; a DirectX map lights its bumps inverted.", "Export the normal map with the OpenGL preset, or invert its green channel."));
  }

  readChoice(spec, "alphaMode", ALPHA_MODES, undefined, findings);
}

function checkCages(spec, kind, findings) {
  const before = findings.length;
  const inner = readBoolean(spec, ["innerCage", "hasInnerCage"], findings);
  const outer = readBoolean(spec, ["outerCage", "hasOuterCage"], findings);
  const unreadable = findings.length > before;
  if (!CAGED_KINDS.has(kind) || unreadable || (inner === undefined && outer === undefined)) return;
  if (inner !== true || outer !== true) {
    findings.push(finding("missing-clothing-cage", "Blocker", "cage", "Layered clothing requires both an inner cage and an outer cage.", "Include paired _InnerCage and _OuterCage meshes built from the Roblox cage template."));
  }
}

function checkCollision(spec, findings) {
  const fidelity = readChoice(spec, "collisionFidelity", COLLISION_FIDELITIES, undefined, findings);
  const dynamic = readBoolean(spec, ["dynamic"], findings);
  if (fidelity === "scalable") {
    findings.push(finding("removed-collision-fidelity", "Blocker", "collisionFidelity", "CollisionFidelity.Scalable no longer exists in the engine.", "Use Box, Hull, Default, or Tunable."));
  } else if (fidelity === "preciseconvexdecomposition" && dynamic === true) {
    findings.push(finding("expensive-collision-fidelity", "Advisory", "collisionFidelity", "PreciseConvexDecomposition on a moving part raises physics cost.", "Use Box or Hull on dynamic meshes unless exact concave collision is needed."));
  }
}

function checkFacs(spec, kind, bodyPart, findings) {
  if (spec.facsPoses === undefined || spec.facsPoses === null) return;
  if (!Array.isArray(spec.facsPoses) || spec.facsPoses.some((pose) => typeof pose !== "string")) {
    findings.push(invalidValue("facsPoses", spec.facsPoses, "an array of FACS pose names"));
    return;
  }
  if (kind !== "body-part" || bodyPart !== "head") return;
  const present = new Set(spec.facsPoses);
  const missing = REQUIRED_FACS_POSES.filter((pose) => !present.has(pose));
  if (missing.length > 0) {
    findings.push(finding("missing-facs-pose", "Blocker", "facsPoses", `The dynamic head lacks ${missing.length} required FACS pose(s): ${missing.join(", ")}.`, "Author every required pose on the head's FaceControls before upload."));
  }
}

function checkAssetIds(spec, findings) {
  if (spec.assetIds === undefined || spec.assetIds === null) return;
  if (!Array.isArray(spec.assetIds)) {
    findings.push(invalidValue("assetIds", spec.assetIds, "an array of rbxassetid://<id> strings"));
    return;
  }
  for (const id of spec.assetIds) {
    if (typeof id !== "string" || !ASSET_URI.test(id.trim())) {
      findings.push(finding("invalid-asset-uri", "Correctness", "assetIds", `Asset reference "${String(id).slice(0, 80)}" is not a rbxassetid://<id> URI.`, "Pass canonical rbxassetid://<numeric-id> references."));
    }
  }
}

/**
 * Validates a 3D, avatar, or world asset specification object and returns structured findings.
 */
export function checkAssetSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return {
      clean: false,
      count: 1,
      findings: [finding("invalid-spec", "Blocker", "spec", "Asset spec must be an object.", "Pass an object with fields such as kind, triangles, textureSize, and materialCount.")],
    };
  }

  const findings = [];
  checkFields(spec, FIELDS, "triangles, textureSize, materialCount, and uvSetCount", findings);

  const kind = readChoice(spec, "kind", ASSET_KINDS, "accessory", findings) ?? "accessory";
  const bodyPart = readChoice(spec, "bodyPart", Object.keys(BODY_TRIANGLE_CAPS), undefined, findings);
  if (kind === "body-part" && bodyPart === undefined && spec.bodyPart === undefined) {
    findings.push(finding("missing-body-part", "Correctness", "bodyPart", "A body-part spec needs bodyPart to pick its triangle cap.", "Set bodyPart to head, torso, arm, or leg."));
  }
  const marketplace = readBoolean(spec, ["marketplace"], findings) === true;

  checkTriangles(spec, kind, bodyPart, findings);
  checkScale(spec, findings);
  checkTextures(spec, kind, marketplace, findings);
  checkMeshData(spec, findings);
  checkCages(spec, kind, findings);
  checkCollision(spec, findings);
  checkFacs(spec, kind, bodyPart, findings);
  checkAssetIds(spec, findings);

  return { clean: findings.length === 0, count: findings.length, findings };
}
