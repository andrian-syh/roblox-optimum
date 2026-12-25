---
name: design-systems
description: "Designs Roblox core loops, 30-second tactile hooks, 5-minute session goals, D1/D7/D30 retention arcs, friction-free onboarding, and GDD specs (TPL-DES-01, TPL-DES-02). Grounds decisions in Roblox genre conventions (tycoon, obby, simulator, roleplaying), mobile-first Tourists-to-Locals pacing, intentional co-play, and Configs/Experiments tuning."
license: MIT
compatibility: "Roblox Creator Docs Game Design, ConfigService, Experiments"
metadata:
  version: "2.1.6"
  pack: "design-economy"
allowed-tools: "Read Grep Glob"
---

# Roblox game design systems

Structure games around a fast, tactile core loop, visible progression arcs, and extensible systems that convert short-session tourists into long-term community locals.

Goal order: immediate fun within 5 minutes, clear three-part core loop, zero onboarding friction, social and live-ops extensibility.

## Pacing and retention horizons

| Horizon | Target outcome | Primary design levers |
| :--- | :--- | :--- |
| 30-second hook | Immediate kinetic feedback & clear objective | Tactile controls, visual signposting, zero wall-of-text dialogs |
| 5-minute goal | Complete first core-loop cycle ("moment of joy") | Low early XP/cost thresholds, contextual tutorials, timed hints |
| D1 retention | Players return after first session | Core loop clarity, FTUE funnel completion, mobile performance |
| D7 retention | Habitual progression | Visible short/mid/long goals (quests, skill trees, collections) |
| D30 retention | Community depth & replayability | Social co-play (parties, guilds, trading, reserved servers), content updates (2-4 wk minor, 2-3 mo major) |

## Reference routing

- [loops-and-gdd-templates.md](references/loops-and-gdd-templates.md): three-part core loop model, Roblox genre definitions, FTUE friction removal, Tourist-to-Local social design, and full `TPL-DES-01` (Vision & Core Loop) and `TPL-DES-02` (Feature Design Spec) templates

## Core design workflow

1. **Author `TPL-DES-01` before prototyping (`G0`):** lock target audience (Kids/Select vs 16+), genre/subgenre (changeable once every 30 days at most), core loop (minute-to-minute interaction, repeated actions, progression engine), and whether paid random items exist.
2. **Validate core feel in Studio (`G1`):** build a reusable Studio prototype rather than paper-only mockups; verify the 30-second hook and 5-minute first cycle with directed playtests.
3. **Eliminate onboarding friction:** start players in motion, teach via visual cues, contextual just-in-time prompts, and playtest-calibrated timed hints (for example highlighting a button after 10 seconds if playtests show median discovery at 10s).
4. **Tune with `ConfigService` and `Experiments`:** externalize early XP thresholds, starter currency, and hint delays to Configs so designers tune live without server restarts.
5. **Write `TPL-DES-02` per feature:** specify rules, shared vocabulary, analytics events, and technical constraints in one concise file per system.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Model sinks/faucets, pricing, and PolicyService gates | [economy-monetization](../economy-monetization/SKILL.md) | `skill://roblox-optimum/design-economy/economy-monetization` |
| Design mobile-first HUD hierarchy and FTUE cues | `ui-ux-design` | `skill://roblox-optimum/ui-2d/ui-ux-design` |
| Implement progression, quests, and ConfigService in Luau | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Instrument onboarding funnels and analyze D1/D7 drop-offs | `data-analytics` | `skill://roblox-optimum/growth-pm/data-analytics` |
| Gate `G0` (`TPL-DES-01`) and `G1` (`TPL-DES-02`) milestones | `pm-production` | `skill://roblox-optimum/growth-pm/pm-production` |
