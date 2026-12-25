# Funnel instrumentation, Open Cloud queries, and experiments

Read Roblox analytics accurately across dashboard maturity tiers, server event limits, and A/B experiments.

## Dashboard unlock thresholds and cohort mechanics

| Threshold | Unlocked capability | Fallback below threshold |
| :--- | :--- | :--- |
| `> 10` DAU & `10+` hrs over 7 days | Full Creator Hub KPIs (retention, monetization, session time) | `View Events` near-real-time stream + `Error Report` |
| `100+` DAU | Similar Experiences benchmark scorecard + `Alerts` (up to 20 webhook rules) | Manual daily Error Report + playtest tracking |
| `1,000+` DAU | Statistically reliable `Experiments` (`>= 10,000` combined users for early-harm checks) | `ConfigService` staged tuning + structured playtests |

- **Metric definitions:** `DAU` = unique players joining at least once per day; `Session Time` = total playtime / session count; `D1 Retention` = share of new users returning after their first session ends; `Conversion Rate` = paying share of DAU; `ARPPU` = revenue / paying users; `ARPDAU` = revenue / DAU.
- **Cohort lag & tourist spikes:** `D1`/`D7`/`D30` plot against the user's **first-play date** (10-day daily / 10-week Monday-Sunday cohort tables). Recent cohorts naturally lack `D7`/`D30` points, and paid/viral user spikes temporarily depress retention ratios before stabilizing.
- **Per-version performance:** slice client frame rate, CPU, memory, OOM exits, and crash rate by `Place Version` after every publish to separate code regressions from acquisition shifts.

## AnalyticsService limits and hygiene

All `AnalyticsService` events (`Economy`, `Funnel`, `Journey`, `Custom`) execute **server-side only** in published experiences and expire from dashboards `90` days after the last received event (`24h` chart delay; `View Events` shows near-real-time rows).

- **Global rate limit:** `120 + (20 * CCU)` requests per minute, reset daily. Repeated duplicate funnel steps still consume quota even though funnels count each step once.
- **Onboarding & custom funnels:** max `10` funnels x `100` steps each (`10` recent `funnelSessionId`s per user; `180`-day step expiry). Call `LogOnboardingFunnelStepEvent(player, 1, "Joined")` on `PlayerAdded` so step drop-offs have an accurate denominator.
- **Cardinality caps (prevent `"Other"` collapse):**
  - Max `100` custom event names (prefer `LogCustomEvent` with up to `3` `CustomField01..03` strings; `8,000` combined unique custom-field values total).
  - `LogEconomyEvent`: max `20` `transactionType` values and `100` `itemSku` values before `"Other"` grouping; keep primary tracked currencies to `<= 5` (`10` hard resource limit).
- **Runtime personalization:** use `AnalyticsService:GetPlayerSegmentsAsync()` to adapt UI, starter offers, or onboarding for tenure/spender segments (`Active Spender` = `$9.99+` spend in 60 days).

## Open Cloud Analytics Query API

Use Open Cloud (`universe.analytics:read` API key scope; Tier `R` read call under `studio-ops`) to pull aggregated `DAU`, revenue, and retention series filtered/grouped by platform, country, and age group for external reporting or post-release checkups. The same scope reads Roblox's own insights and the scorecard against similar games; calls and a report recipe are in open-cloud-workflows.md (in `studio-ops`).

## Experiments and ConfigService readouts

Experiment results break down by player segment (age bracket, gender, new or returning, spender status), each with its own lift and significance; custom metrics have no segments yet.

- **Design constraints:** max `2` variants + `1` control (`3` balanced variants for matchmaking, 1 matchmaking experiment at a time); duration `14` to `60` days; schedule/allocation locks once started; never assign two active experiments to one config key.
- **Enrollment discipline:** players enter an experiment the instant `GetValue()` runs on a `ConfigService:GetConfigForPlayerAsync(player)` snapshot (`GetConfigAsync()` does NOT enroll). Call `GetValue()` right before the feature boundary so unreached players do not dilute statistical power.
- **Validity checks:**
  - **Sample Ratio Mismatch (SRM):** checked every 5 minutes in the first 24 hours, then daily. Stop and restart immediately if SRM fires.
  - **Early-harm thresholds:** `-10%` playtime, `-20%` ARPU, or `-20%` payer conversion (evaluated only once combined cohort exceeds `10,000` players; triggers email, notification, and optional webhook).
  - **Confounders:** account for early novelty spikes, avoid shipping unrelated content changes mid-experiment, and avoid declaring launch decisions from early-harm numbers.
