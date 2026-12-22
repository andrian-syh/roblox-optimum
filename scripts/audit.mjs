#!/usr/bin/env node
/**
 * Structural, budget, link, dependency-inversion, and prose-audit CI gate. Each concern lives in
 * its own module under `scripts/audit/`; this file runs them in order and prints the result.
 */

import { auditPackageAndManifests } from "./audit/manifests.mjs";
import { auditHooks } from "./audit/hooks.mjs";
import { auditPacksAndSkills, auditPackManifests } from "./audit/packs.mjs";
import { auditLinksAndDates, auditProseQuality, auditTagsAndForumLinks, auditChangelog } from "./audit/docs.mjs";
import { auditRulesAndCardSync, auditDependencyInversion, auditComments } from "./audit/code.mjs";
import { notes, problems } from "./audit/context.mjs";

auditPackageAndManifests();
auditHooks();
auditPacksAndSkills();
auditLinksAndDates();
auditRulesAndCardSync();
auditDependencyInversion();
auditProseQuality();
auditComments();
auditTagsAndForumLinks();
auditChangelog();
auditPackManifests();

for (const n of notes) console.log(`  ${n}`);
if (problems.length === 0) {
  console.log("\naudit: no structural problems");
} else {
  console.error(`\naudit: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
