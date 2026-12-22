---
name: eng-review
description: "Reviews and audits existing Roblox and Luau code for exploits, memory leaks, data loss, and deprecated APIs. Reports Blocker, Correctness, or Advisory severity behind a four-step confidence gate and scores systems 1 to 5 across six dimensions."
license: MIT
compatibility: "Roblox Studio, Rojo, Argon, Azul, Luau"
metadata:
  version: "2.1.1"
  pack: "engineering"
allowed-tools: "Read Grep Glob mcp__plugin_roblox-optimum_roblox-optimum__check_luau mcp__plugin_roblox-optimum_roblox-optimum__explain_finding"
effort: high
---

# Roblox code review

Inspect and score existing Luau code without editing files. When a task shifts to writing fixes or refactoring, hand off to `eng-luau`.

Goal order: accurate findings, calibrated severity, actionable scenarios, concise output.

## Session invariants (must survive compaction)

```text
ROBLOX CODE REVIEW - INVARIANT CARD
1  One severity per finding, chosen after the confidence gate:
   Blocker      - security, data loss, a guaranteed leak.
   Correctness  - a real bug with a concrete failure scenario.
   Advisory     - style, layout, micro-optimization.
2  CONFIDENCE GATE - all four before a finding is reported:
   - Trace both sides of paired logic (the create and the destroy,
     the fire and the receive). Half a trace is not a finding.
   - Assume the odd shape may be intentional until the trace says otherwise.
   - Demand a concrete failure scenario: inputs or state, then the wrong
     outcome. "Could be a problem" is not a finding.
   - Verify the API against the target environment, not against memory.
3  Read the false-positive catalog BEFORE reporting. Every rule has shapes
   that only look like violations.
4  Advisory items are PROPOSED, never applied. Unrelated code is never
   reformatted. Nothing is refactored on this skill's initiative.
5  Engine facts are cited or marked unverified. Never assert from memory.
6  Report what the evidence supports. An unscored dimension is stated as
   unscored, never estimated.
7  User authority outranks this skill.
```

## Choosing review scope

| Request | Action |
| :--- | :--- |
| Review a file, diff, PR, or suspected defect | Follow the finding review flow below |
| Audit or score an architecture or full system | Follow [evaluation-matrix.md](../eng-luau/references/evaluation-matrix.md) or delegate to `roblox-optimum:auditor` |

An audit that turns up a specific defect still reports it through the severity model. A finding review never silently expands into an audit: state that the scope is larger and ask.

## Finding review flow

1. Establish environment facts first: Server Authority mode (`OFF` by default), community libraries, `StreamingEnabled`, rig type, strictness header, and sync setup. State unresolved facts explicitly.
2. Trace both sides of paired logic (create and destroy, fire and receive).
3. Run the four-part confidence gate on every candidate finding.
4. Check [false-positives.md](../eng-luau/references/false-positives.md) and [false-positives-regression.md](../eng-luau/references/false-positives-regression.md) before reporting.
5. Assign one severity with a concrete failure scenario.
6. Stop at reporting; fixing belongs to `eng-luau`.

## Reference standards

- [runtime-rules.md](../eng-luau/references/runtime-rules.md), [security.md](../eng-luau/references/security.md), [server-authority.md](../eng-luau/references/server-authority.md)
- [patterns/data.md](../eng-luau/references/patterns/data.md), [patterns/lifecycle.md](../eng-luau/references/patterns/lifecycle.md), [patterns/network.md](../eng-luau/references/patterns/network.md)
- [performance.md](../eng-luau/references/performance.md), [style-rules.md](../eng-luau/references/style-rules.md), [section-layout.md](../eng-luau/references/section-layout.md)
- [monetization-policy.md](../eng-luau/references/monetization-policy.md), [release-readiness.md](../eng-luau/references/release-readiness.md), [limits-budgets.md](../eng-luau/references/limits-budgets.md)
- [currency/engine-physics-world.md](../eng-luau/references/currency/engine-physics-world.md), [currency/luau-runtime-task.md](../eng-luau/references/currency/luau-runtime-task.md), [currency/ui-input-audio.md](../eng-luau/references/currency/ui-input-audio.md), [currency/cloud-data-publishing.md](../eng-luau/references/currency/cloud-data-publishing.md)
- [workflow.md](../eng-luau/references/workflow.md#reviewrefactor-mode) and [review-checklist.md](../eng-luau/references/review-checklist.md)

Never flag an API as nonexistent because a docs page omits it, and never clear a suspicious API from memory without checking the currency shards.

## Reporting

Present one finding per line ordered by severity then blast radius: file/line, defect, failure scenario, severity. Omit preamble and filler praise. If nothing is wrong, state that the review is clean; never invent an Advisory to fill the silence.

## Hand-offs and user authority

- Fixing findings belongs to `eng-luau` (and [review-checklist.md](../eng-luau/references/review-checklist.md) is the finishing gate).
- Explaining a reported symptom belongs to `eng-debug`; reviewing the first plausible file against a symptom finds real advisories while missing the cause.
- Never refactor, restructure, or clean up on this skill's initiative: recommend, and let the user decide.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Implement fixes or refactor Luau | [eng-luau](../eng-luau/SKILL.md) | `skill://roblox-optimum/engineering/eng-luau` |
| Diagnose an unlocated symptom | [eng-debug](../eng-debug/SKILL.md) | `skill://roblox-optimum/engineering/eng-debug` |
| Run playtests or Studio MCP checks | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| Audit economy sinks and monetization | `economy-monetization` | `skill://roblox-optimum/design-economy/economy-monetization` |
| Verify UI tokens, contrast, and accessibility specs | `ui-ux-systems` | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
