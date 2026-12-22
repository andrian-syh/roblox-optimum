/**
 * Validates 3D, UGC accessory, layered clothing, and world asset metadata against Roblox
 * triangle caps, unit scale (1 unit = 1 stud), PBR texture limits, cages, and collision settings.
 */

import { readChoice, readNumber } from "./spec-values.mjs";

const ASSET_KINDS = ["accessory", "clothing", "layered-clothing", "prop", "environment"];
const VALID_ASSET_URI = /^(?:rbxassetid:\/\/\d+|https?:\/\/.+)$/i;

/**
 * Validates a 3D or UGC asset specification object and returns structured findings.
 */
export function checkAssetSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return {
      clean: false,
      count: 1,
      findings: [{ code: "invalid-spec", severity: "Blocker", field: "spec", message: "Asset spec must be an object.", fix: "Pass an object describing triangles, scale, textures, cages, and collisionFidelity." }],
    };
  }

  const findings = [];
  const kind = readChoice(spec, "kind", ASSET_KINDS, "accessory", findings) ?? "accessory";
  const triangles = readNumber(spec, ["triangles", "triangleCount"], findings);

  if (triangles !== undefined) {
    const maxTris = kind === "prop" || kind === "environment" ? 10000 : 4000;
    if (triangles <= 0) {
      findings.push({
        code: "invalid-triangle-count",
        severity: "Blocker",
        field: "triangles",
        message: `Triangle count (${triangles}) must be positive.`,
        fix: "Provide the actual mesh triangle count.",
      });
    } else if (triangles > maxTris) {
      findings.push({
        code: "triangle-budget-exceeded",
        severity: kind === "prop" || kind === "environment" ? "Correctness" : "Blocker",
        field: "triangles",
        message: `Triangle count ${triangles} exceeds the ${maxTris} triangle cap for ${kind} assets.`,
        fix: `Decimate or bake details into normal maps so ${kind} geometry stays at or below ${maxTris} triangles.`,
      });
    }
  }

  const unit = typeof spec.scaleUnit === "string" ? spec.scaleUnit.toLowerCase() : null;
  if (unit && unit !== "stud" && unit !== "studs") {
    findings.push({
      code: "unit-scale-mismatch",
      severity: "Blocker",
      field: "scaleUnit",
      message: `Scale unit "${spec.scaleUnit}" does not match Roblox's 1 unit = 1 stud rule.`,
      fix: "Configure Blender/DCC unit scale to 1.0 (1 unit = 1 stud) and apply transforms before FBX/glTF export.",
    });
  }
  const scale = readNumber(spec, ["scale"], findings, { min: 0 });
  if (scale !== undefined && Math.abs(scale - 1) > 0.001) {
    findings.push({
      code: "unapplied-scale",
      severity: "Correctness",
      field: "scale",
      message: `Export scale ${scale} differs from 1.0 (1 unit = 1 stud).`,
      fix: "Apply object scale in DCC (Ctrl+A > Scale) so scale equals 1.0.",
    });
  }

  const texSize = readNumber(spec, ["textureSize", "pbrMaxSize"], findings, { min: 1 });
  const maxTex = kind === "environment" || kind === "prop" ? 512 : 1024;
  if (texSize !== undefined && texSize > maxTex) {
    findings.push({
      code: "pbr-texture-too-large",
      severity: "Correctness",
      field: "textureSize",
      message: `Texture resolution ${texSize}px exceeds the ${maxTex}px budget for ${kind}.`,
      fix: `Resize PBR maps (ColorMap, NormalMap, RoughnessMap, MetalnessMap) to ${maxTex}x${maxTex} or smaller.`,
    });
  }

  if (kind === "clothing" || kind === "layered-clothing") {
    const hasInner = Boolean(spec.innerCage ?? spec.hasInnerCage);
    const hasOuter = Boolean(spec.outerCage ?? spec.hasOuterCage);
    if (!hasInner || !hasOuter) {
      findings.push({
        code: "missing-clothing-cage",
        severity: "Blocker",
        field: "cage",
        message: "Layered clothing requires both InnerCage and OuterCage meshes.",
        fix: "Include paired, non-intersecting InnerCage and OuterCage WrapLayer meshes matching the body template.",
      });
    }
  }

  if (typeof spec.collisionFidelity === "string") {
    if (spec.collisionFidelity === "Scalable") {
      findings.push({
        code: "removed-collision-fidelity",
        severity: "Blocker",
        field: "collisionFidelity",
        message: "Enum.CollisionFidelity.Scalable was removed from Roblox Engine.",
        fix: "Use Enum.CollisionFidelity.Tunable, Box, or Hull.",
      });
    } else if (spec.collisionFidelity === "PreciseConvexDecomposition" && spec.dynamic) {
      findings.push({
        code: "expensive-collision-fidelity",
        severity: "Advisory",
        field: "collisionFidelity",
        message: "PreciseConvexDecomposition on dynamic or moving parts increases physics solver cost.",
        fix: "Use Box or Hull collision fidelity for dynamic meshes where exact concave hulls are unneeded.",
      });
    }
  }

  if (Array.isArray(spec.assetIds)) {
    for (const id of spec.assetIds) {
      if (typeof id !== "string" || !VALID_ASSET_URI.test(id)) {
        findings.push({
          code: "invalid-asset-uri",
          severity: "Correctness",
          field: "assetIds",
          message: `Asset reference "${String(id)}" is not a valid rbxassetid://<id> URI.`,
          fix: "Pass canonical rbxassetid://<numeric-id> references and validate ownership before InsertService loads.",
        });
      }
    }
  }

  return {
    clean: findings.length === 0,
    count: findings.length,
    findings,
  };
}
