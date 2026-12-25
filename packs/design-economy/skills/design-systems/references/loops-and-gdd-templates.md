# Core loops, onboarding pacing, and GDD templates

Use Roblox's three-part loop model, genre conventions, and single-page templates to align design, engineering, and art without bloated documentation.

## Three-part core loop and motivation

- **Core loop anatomy:** every Roblox loop connects (1) **minute-to-minute player interaction**, (2) **most repeated set of actions**, and (3) **progression engine** (for example: explore -> dodge/strike/block -> upgrade skill tree). Without a progression engine, gameplay turns repetitive quickly.
- **MDA & SDT alignment:** design mechanics to produce clear dynamics and target aesthetics (Challenge, Fellowship, Discovery, Expression) while satisfying player **autonomy**, **competence** (balanced flow difficulty), and **relatedness** (social play).
- **Tourist-to-Local conversion:** Roblox players hop between experiences with friends. Single-player loops struggle to retain; embed social co-play (friend invites, party bonuses, reserved-server co-op, visible avatars, affordable private servers) and streamer-friendly camera/HUD-hide toggles.

## Genre norms and platform constraints

Match familiar genre patterns (like bottom-bar inventory slots) so mobile players grasp controls immediately:

- **Tycoon:** collect currency from droppers to purchase construction pads that unlock stronger droppers and new wings.
- **Obby:** climb, jump, and traverse sequential obstacle stages toward a course goal.
- **Simulator:** repeat simple actions to fill capacity or upgrade tools, trading up tiers for multiplier progression.
- **Roleplaying:** imaginative social exploration, avatar customization, and world interaction rather than linear scripted story.
- **Genre lock:** genre and subgenre choices affect Charts sorting and can only be changed once every 30 days per the docs; creators still report a 3-month lock.

## Onboarding (FTUE) and session pacing

Roblox measures FTUE success by **D1 retention** and **onboarding goal completion**:

1. **Teach the essentials:** communicate what to do and why (never assume players read multi-paragraph modals).
2. **Get to the fun quickly:** players decide whether to bounce within 60 to 180 seconds; reach the core loop inside 5 minutes.
3. **Leave players wanting more:** surface short-term (next upgrade), mid-term (quest/collection), and long-term (prestige/season) goals immediately after a celebratory "moment of joy".
4. **Three onboarding tools:**
   - *Visual elements:* trails, arrows, world contrast, iconography (language-agnostic).
   - *Contextual tutorials:* just-in-time triggers when approaching a station or holding an item.
   - *Timed hints:* playtest to find median completion time (e.g., 10s), then highlight the target at 11s; A/B test hint delays and starter currency via `Experiments` and promote winners via `Configs`.

## TPL-DES-01: Vision and core loop (G0 artifact)

Keep `TPL-DES-01` to one page so the entire team shares one mental model at `G0`:

```markdown
# Vision and core loop: <Experience Name>

- **Owner:** <Game Designer> | **Target audience:** <All ages (Kids/Select) | 16+ | 18+>
- **Genre / Subgenre:** <Primary> / <Subgenre>
- **Paid random items:** <None | Cosmetic-only with PolicyService gate> (impact on rating/policy noted)
- **Group ownership:** <Creator Group Name / ID>

## Design pillars (max 3)
1. <Pillar 1: e.g., 30-second tactile traversal>
2. <Pillar 2: Cooperative 2-to-4 player boss loops>
3. <Pillar 3: Extensible weekly event islands>

## Three-part core loop
1. **Minute-to-minute interaction:** <what the player sees and controls every second>
2. **Most repeated actions:** <collect / craft / fight / upgrade cycle>
3. **Progression engine:** <how rewards unlock harder tiers and social status>

## 30s hook and 5-minute session goal
- **First 30 seconds:** <immediate world action on spawn>
- **First 5 minutes:** <first milestone + celebration moment>
```

## TPL-DES-02: Feature design spec (G1+ artifact)

Write one focused `TPL-DES-02` file per major system (quests, pets, crafting, trading) instead of a monolithic GDD:

```markdown
# Feature spec: <Feature Name>

- **Status:** <Draft | Approved> | **Owner:** <Role> | **Linked loop step:** <Core loop link>

## Goal and player value
<1-2 sentences on why players care and which retention horizon (D1/D7/D30) it serves.>

## Rules and edge cases
- <Core mechanic rules, caps, cooldowns, fail states>
- <Multiplayer / trading / anti-exploit invariants>

## Shared vocabulary
| Term | Definition in code and UI |
| :--- | :--- |
| <Term> | <Exact meaning> |

## Technical and analytics contract
- **Server authority:** <state owned by server, remote validation bounds>
- **Configs keys:** <live-tunable values>
- **Analytics events:** <Funnel steps / LogEconomyEvent source-sink / CustomEvent>
```
