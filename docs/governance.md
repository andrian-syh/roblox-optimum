# Plugin engineering standards and governance

Every skill, rule, validator, and document in this repository follows strict size budgets, evidence verification rules, and prose quality checks enforced in CI.

## Context budgets

| Artifact type | Limit | Purpose |
| :--- | :--- | :--- |
| Skills per pack | 1 to 3 | Prevents context dilution when a single role pack loads. |
| Skill card (`SKILL.md`) | 500 lines and 20,480 bytes | Keeps full skill instructions compact; move deep tables to `references/`. |
| Skill frontmatter | 7 keys | Restricts metadata to `name`, `description`, `license`, `compatibility`, `metadata`, `argument-hint`, `effort`. Leave out `allowed-tools`: Claude Code asks for permission before it opens a skill that has it. |
| Skill description | 922 characters | Leaves headroom below host listing limits while preserving cross-skill routing cues. |
| Reference page (`references/*.md`) | 25,600 bytes | Keeps individual reference files small enough to read whole without truncation. |
| Subagent definition (`agents/*.md`) | 12,288 bytes | Stays well below subagent context warnings. |
| Antigravity compiled rule (`rules/roblox-luau.md`) | 20,480 bytes | Fits comfortably beneath Antigravity's 24 KB file limit. |

## Evidence tiers

Every technical claim or API recommendation must trace to one of three tiers:

1. Tier A: Engine API Dump (`API-Dump.json`), Open Cloud `openapi.json`, or a live `execute_luau` Studio probe.
2. Tier B: Dated official Roblox Creator Documentation or official harness specifications.
3. Tier C: Audited standard operating procedures, pinned library contracts, or a tool vendor's own documentation, terms, or repository for facts about that tool.

Reference pages show the basis of a claim beside it: `[Roblox]`, `[Standard]`, `[Vendor]`, or `[Heuristic]`. Assertions about new or undocumented APIs that lack Tier A or Tier B proof must be labeled `[Verify]` or `[UNVERIFIED]`.

Write an open point as the action the reader takes, such as "read the terms of the current plan before a release". Leave out remarks about what the authors opened, ran, or skipped; that record belongs in the pull request.

## Change impact gate

Every addition or modification to rules, skills, or validators must provide at least one measurable benefit:

- Catching a concrete defect or exploit vector.
- Producing a positive delta on two-arm skill evaluations.
- Updating a stale Tier A or Tier B engine fact.
- Reducing token or byte footprint without losing accuracy.

## Two-stage prose pipeline

All Markdown files pass two gates before merging:

1. Authoring pass: Remove AI writing tells (contrastive staging, repetitive closers, forced triads, stock filler words, decorative formatting, and meta-narration) while preserving every numeric threshold and technical fact.
2. CI prose audit: `scripts/lib/prose/prose-audit.mjs` strips frontmatter, fenced code, inline code, and URLs, then fails `npm test` on em dashes, en dashes, double-hyphen dashes, emojis, decorative arrows, stock AI phrases, meta-narration openers, non-sentence-case headings, and banned informal terms.

## Release and version policy

Version numbers stay locked across `package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.antigravity-plugin/plugin.json`, `plugin.json`, pack manifests, and skill frontmatter via `node scripts/check-versions.mjs`. No configuration or documentation file may pin `@latest` or a fixed patch release in install snippets.

Each release raises one part of the `X.Y.Z` version, chosen by the largest change it ships:

- Patch (`Z`): corrections and refreshes within the existing scope, such as fact updates, reference rewrites, new or adjusted checker rules, Open Cloud tier fixes, and small improvements to existing skills, validators, or tools.
- Minor (`Y`): a new capability, such as a skill, role pack, MCP tool, or Tier-1 harness, or a substantial change to how an existing capability behaves.
- Major (`X`): a change to the repository's foundation that requires users to migrate, such as renamed or removed skills, a new pack layout, or removed commands.
