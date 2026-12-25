# Production gates, handovers, QA sign-off, and LiveOps runbooks

Standardized checkpoints for teams shipping and operating live Roblox experiences.

## G1 Server Authority assessment

Decide `AuthorityMode` at `G1` because enabling Server Authority automatically turns on five dependent settings (including `StreamingEnabled` and `SignalBehavior = Deferred`), increases server CPU cost, and imposes runtime limits (such as `8` active Animator tracks and `64` attributes per Instance). Record answers to four questions:

1. Does player-vs-player fairness depend on movement or physics currently controlled by the client?
2. Can the game run cleanly with all five coupled engine settings enabled?
3. Does any mechanic exceed Server Authority instance/animator caps?
4. What is the measured server CPU delta on the prototype versus default mode?

## Discipline handover checklists

- **Design -> Engineering (`TPL-DES-02`):** approved rules, shared vocabulary table, server-owned state boundaries, `Configs` keys, and `AnalyticsService` events.
- **Art/Audio -> Engineering (`TPL-ART-01`):** asset IDs owned by the Creator Group (or explicit Experience permissions granted), `check_asset_spec` clean pass, documented IP/license ownership, and `OpenUse` confirmed for Marketplace items.
- **Engineering PR (`TPL-PRG-01`):** `npx roblox-optimum --check` clean, multi-client test note for replicated changes, zero hardcoded secrets, and peer review sign-off.
- **Least-privilege Group Roles & API Keys (`TPL-SEC-01`):**
  - Keep Group Owner on a dedicated owner-only account (never used for daily dev).
  - Separate `Edit experiences` (also opens Data Stores Manager; restrict contractors to staging experiences per-game) from `Publish experiences`.
  - Run CI/CD Open Cloud keys from a dedicated Automation alt account with `Restrict by Experience` + IP CIDR + minimum scopes; keys auto-expire after `60` days unused and are revoked if the creator loses permissions.
  - Require second-person approval before irreversible `OpenUse` switches or external-game asset grants.

## QA bug triage: Severity vs Priority

Separate technical impact (**Severity**) from release scheduling (**Priority**), and require someone other than the fixer to verify closure:

| Severity | Definition | Priority | Release rule |
| :--- | :--- | :--- | :--- |
| `Critical` | Unplayable crash/join failure, data loss/corruption, double/lost purchase, unfiltered player text, missing paid-random odds, client exploit | `P1` | Blocks release (`G3` / update) or triggers immediate hotfix |
| `Major` | Core feature fails with no workaround, or reference-device FPS breaks budget | `P1` / `P2` | Fix before release unless Product Owner signs explicit waiver |
| `Minor` | Feature impaired with reasonable workaround | `P2` / `P3` | Scheduled next update |
| `Cosmetic` | Visual or copy defect with zero functional impact | `P3` | Backlog |

## Release, restart, and rollback runbook

1. **Freeze release branch & pass CI:** confirm `check_luau` / static checks pass and run a `Server & Clients` two-client smoke test on staging.
2. **Publish cleanly:** enter descriptive Version Notes in Studio (required for publish and `Generate publish notes`). Remember Open Cloud Assets API (`PATCH /assets/v1/assets/{placeId}` with `published: true`, polling the returned Operation ID until `done`) does **not** update `EditableImage`, `EditableMesh`, `PartOperation`, `SurfaceAppearance`, or `BaseWrap`; publish from Studio whenever those change.
3. **Config-first rollout:** use `Configs` (`Publish now` `15s-1m` or `Publish over 15 min`; max `1,000` active configs, `100,000` chars string/JSON, `100` conditions/game, `20`/key) for live tuning without restarting servers; copy configs carefully since `Publish As` overwrites the entire target config set.
4. **Restart outdated servers:** select **Restart only servers with outdated versions** with a `1-60` minute bleed-off delay (`ServerRestartScheduled` fires `Enum.CloseReason.DeveloperUpdate`; Open Cloud `POST /cloud/v2/universes/{universe_id}:restartServers` with `universe:write`). Avoid legacy soft-shutdown teleport scripts.
5. **Rollback (`Version History`):** restoring a prior version in Studio or Creator Dashboard creates a **new unpublished version**. To go live with the rollback, open that version in Studio, publish it, and restart outdated servers.

## LiveOps incidents, refunds, and RTBF webhooks

- **Check `status.roblox.com` first:** confirm Roblox platform services (Data Store, Game Join, Asset Delivery) are healthy before declaring an internal incident.
- **Incident tiers (matching Roblox `Alerts` at `100+` DAU):**
  - `I1 Critical`: widespread join failure, data loss, broken purchases, PII leak, or account compromise. Mandatory postmortem with second-person review (external PII breaches trigger `72`-hour notification obligations).
  - `I2 Medium`: major feature failure for subset, post-release error spike, or budget regression. Mandatory postmortem.
  - `I3 Low`: bounded impact with workaround. Postmortem optional.
- **`Transaction Refunded` webhook runbook:** verify webhook secret/signature, extract `PurchaseId`/`ProductId`/`PlayerId`, mark the receipt refunded in `DataStoreService`, revoke durable pass/item grants idempotently, and record an audit entry.
- **Right to Erasure (`RTBF`):** process Roblox daily erasure messages and `Right to Erasure Request` webhooks across all DataStores and external logs within `30` days ([RTBF](https://create.roblox.com/docs/cloud-services/data-stores/right-to-be-forgotten)).
