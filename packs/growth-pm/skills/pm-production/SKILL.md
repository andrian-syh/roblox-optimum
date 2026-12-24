---
name: pm-production
description: "Orchestrates Roblox production stage gates (G0 Concept, G1 Ready for Production, G2 Limited Public Test, G3 First Launch), cross-role sprint handoffs, QA severity triage, group role least-privilege access, and LiveOps incident / Transaction Refunded webhook runbooks. Enforces group ownership from G0, Server Authority assessment at G1, multi-client smoke tests, version-note publishing, and safe server restarts/rollbacks."
license: MIT
compatibility: "Roblox Creator Hub, Version History, Configs, Alerts, Open Cloud Webhooks"
metadata:
  version: "2.1.4"
  pack: "growth-pm"
allowed-tools: "Read Grep Glob"
---

# Roblox production stage gates, QA sign-off, and LiveOps

Coordinate cross-discipline delivery from concept through live operations with clear go/no-go gates, least-privilege group security, and zero-drama incident recovery.

Goal order: clear gate exit evidence, least-privilege asset/key security, verified multi-client release quality, reversible LiveOps operations.

## Stage gates at a glance (`G0` to `G3`)

| Gate | Core question | Mandatory exit evidence | Decision owner |
| :--- | :--- | :--- | :--- |
| `G0` Concept | Worth prototyping? | `TPL-DES-01` vision/pillars/loop, audience tier, paid-random-item impact, genre, **place created in Creator Group** | Product Owner |
| `G1` Ready for production | Fun and buildable? | Directed Studio playtest notes, core mechanics working, team capacity, **Server Authority assessment**, ms frame budget, code source-of-truth + CI (`IK-PRG-01`), staging place, Access Register (`TPL-SEC-01`) | Product Owner + Lead Programmer |
| `G2` Limited public test | Continue or stop? | Entry: platform audience rules met (or closed `Playtest`/`Early testers`). Exit: external player test data (`Error Report`, playtests, custom events), pre-written Go/No-Go criteria, recorded decision (`TPL-PRD-01`) | Product Owner |
| `G3` First launch | Ready for full launch? | Zero open `Critical` bugs, QA smoke + regression sign-off, Maturity Questionnaire + Kids/Select compliance, `PolicyService` + odds + text filtering, a11y floor, asset IP rights (`TPL-ART-01`) | Product Owner + QA Lead |

Post-launch updates run the compact **Update Release Checklist** (`TPL-OPS-01`) rather than repeating full `G3` discovery, while still verifying every platform release requirement triggered by code, place, `Publish As`, or audience changes.

## Reference routing

- [stage-gates-and-liveops.md](references/stage-gates-and-liveops.md): `G1` Server Authority evaluation, cross-role handover templates, QA bug severity (`Critical`/`Major`/`Minor`/`Cosmetic`) vs priority (`P1`-`P3`), least-privilege Group Roles and API key hygiene, publish/restart/rollback steps, `I1`-`I3` incident runbook, `Transaction Refunded` webhook revocation, and 30-day RTBF handling

## Core operational workflow

1. **Enforce group ownership at `G0`:** create the experience under the Studio Group immediately; transferring a personal prototype later locks private modules and packages.
2. **Assess Server Authority at `G1`:** decide `AuthorityMode = Server` before production code begins (it forces `StreamingEnabled` + `SignalBehavior = Deferred`, increases server CPU, and adds runtime limits such as 8 active Animator tracks and 64 attributes per Instance).
3. **Gate every release with multi-client QA:** separate bug Severity from Priority, require independent second-person verification to close fixes, and run `Server & Clients` two-client smoke tests before publishing.
4. **Execute clean releases and rollbacks:** always write Version Notes on publish, restart only outdated servers with `1-60` min bleed-off, and remember Version History Restore creates an unpublished version that still requires Studio publish + restart.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Clear store listing, maturity, and age-tier rules | [growth-publishing](../growth-publishing/SKILL.md) | `skill://roblox-optimum/growth-pm/growth-publishing` |
| Track post-launch `Place Version` KPIs, Alerts, and funnels | [data-analytics](../data-analytics/SKILL.md) | `skill://roblox-optimum/growth-pm/data-analytics` |
| Run Studio MCP publishes, `restartServers`, and 2-client smoke tests | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| Require code security and architecture review before release | `eng-review` | `skill://roblox-optimum/engineering/eng-review` |
| Lock `TPL-DES-01` and `TPL-DES-02` design deliverables | `design-systems` | `skill://roblox-optimum/design-economy/design-systems` |
