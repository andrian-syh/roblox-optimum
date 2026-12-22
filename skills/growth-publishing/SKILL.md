---
name: growth-publishing
description: "Manages Roblox store listing metadata, Maturity & Compliance questionnaires, Kids/Select age tiers, Recommended for You discovery signals, Ads Manager, Experience Events, and compliant marketing. Covers the 6 core RFY signals (QPTR, bounce, D1-D28 play days, 60-min capped playtime, intentional co-play, spend), Search Ads, Thumbnail Personalization, and anti-spam/no-off-platform-links rules."
license: MIT
compatibility: "Roblox Creator Hub, Ads Manager, Experience Events, PolicyService"
metadata:
  version: "2.1.1"
  pack: "growth-pm"
allowed-tools: "Read Grep Glob Bash(npx roblox-optimum *)"
---

# Roblox publishing, discovery, and compliant growth

Get experiences discovered, compliant, and launched across Roblox age tiers without breaking platform rules or wasting paid traffic before onboarding retains players.

Goal order: stay inside platform policy, separate verified evidence (`code` vs `place` vs `hub`), protect first-session retention before scaling paid traffic, keep briefs concise.

## Session invariants (must survive compaction)

```text
ROBLOX PUBLISHING - INVARIANT CARD
1  Platform numbers move often. Check the currency shard or official Creator
   Docs before quoting thresholds, evaluation counts, or fees.
2  Keep evidence apart: code (read in source), place (read in Studio), hub
   (only the user sees it in Creator Hub). Never mark a hub item done
   until the user confirms it.
3  Recommend; never act outward. Never publish, spend ad budget, edit
   public metadata, or submit nominations without an explicit ask, even
   over open_cloud_invoke.
4  Never propose policy-breaking growth: no in-game off-platform URLs or
   handles, no creator-run raffles or giveaways, no like-for-reward hooks,
   no misleading thumbnails or undisclosed paid promotions.
5  Traffic buys a test, not a rank. Fix onboarding and D1 retention
   before buying ads.
6  Every listing claim, icon, thumbnail, and video matches the live build
   and disclosed odds.
7  Player-facing copy uses the target market's language; keep skill rules
   game-agnostic.
8  User authority outranks this skill.
```

## Reference routing

Read only the reference matching the task:

- [discovery-and-listing.md](references/discovery-and-listing.md): `Recommended for You` 6 core signals, Home/Discover/Search surfaces, store listing rules, Ads Manager, Search Ads, Experience Events, and Update Announcements
- [compliance-and-tiers.md](references/compliance-and-tiers.md): Maturity & Compliance Questionnaire, Roblox Kids/Select evaluation gates, IARC ratings, prohibited marketing rules, and the full launch readiness checklist (`code`/`place`/`hub`)

## Request workflows

1. **Discovery or ranking question:** answer from [discovery-and-listing.md](references/discovery-and-listing.md) with source references and currency caveats; flag non-signals (likes, favorites, raw clicks without play-through).
2. **Launch readiness review:** evaluate `code` rows via `npx roblox-optimum --check` and `eng-review` patterns, `place` rows via Studio MCP (`studio-ops`), and ask the user for `hub` rows in one batch. Report one row per item in the table below (`State` is `done`, `missing`, or `needs user`; any row without evidence is `needs user`, never `done`):

   | ID | State | Evidence | Next action |
   | :--- | :--- | :--- | :--- |

3. **Launch or 90-day live-ops plan:** fit the first-90-days schedule in [discovery-and-listing.md](references/discovery-and-listing.md#first-90-days-plan) to the creator's resources and name the metric deciding each next step.
4. **Store listing or asset brief:** follow authenticity and anti-spam rules (zero "Robux!" or "free" claims, bottom-edge safe framing for thumbnails, localized titles/descriptions matching the live build).
5. **Impressions or player drop:** never assume a code defect first; triage the four platform causes in [discovery-and-listing.md](references/discovery-and-listing.md#when-impressions-fall) and hand funnel metrics to `data-analytics` before asking `eng-debug` to hunt bugs.

## User authority

Publishing, buying ads, and editing a public listing affect real players and money. Recommend, state policy risks once, and follow the user's decision; if a request violates platform policy, name the rule and stop.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Triage CTR, QPTR, bounce, or retention drops | [data-analytics](../data-analytics/SKILL.md) | `skill://roblox-optimum/growth-pm/data-analytics` |
| Coordinate G2/G3 launch gates and checklists | [pm-production](../pm-production/SKILL.md) | `skill://roblox-optimum/growth-pm/pm-production` |
| Produce 16:9 thumbnails, 512x512 icons, and event key art | `art-2d` | `skill://roblox-optimum/ui-2d/art-2d` |
| Verify odds disclosure and `PolicyService` compliance | `economy-monetization` | `skill://roblox-optimum/design-economy/economy-monetization` |
| Publish places, verify live assets, or run playtests | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
