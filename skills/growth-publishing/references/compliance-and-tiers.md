# Audience tiers, compliance rules, and launch checklist

Satisfy age gates, legal obligations, and marketing standards before opening an experience to public traffic. Read `roblox-optimum://references/currency/cloud-data-publishing.md` (via MCP resources or `eng-luau`) for dated threshold updates.

## Maturity labels and audience tiers

| Maturity label | Reachable audiences | Notes |
| :--- | :--- | :--- |
| `Minimal`, `Mild` | Roblox Kids (5-8), Roblox Select (9-15), standard | Eligible for full all-ages reach once evaluation passes |
| `Moderate` | Roblox Select (9-15) and standard (`16+`) | Excludes Roblox Kids (5-8) |
| `Content May Vary` | Age-checked `16+` only | Assigned by one-question fast path when no age-restricted content exists |
| `Restricted` | ID-verified `18+` only | Cannot downgrade label later; blocked in some regions **[Verify]** |

- **Public vs Playtest states:** use `Playtest` (an age-checked creator `9+` invites up to `10` `Early testers` of a similar age, or `Playtest` permissions) before setting `Public`. Going `Public` with `Exclude from recommendations` limits Home impressions during soft tests.
- **16+ launch requirements:** age-checked creator account in good standing at least `2` days old plus Content Ratings Questionnaire.
- **Under-16 (Kids & Select) requirements:** ID verification + 2-Step Verification (held by the Group Owner for group games), `2` consecutive months of Roblox Plus/Premium or refundable `1,000` Robux fee, safety review, and passing the engagement evaluation window tracked in Creator Hub (or optional refundable expedited review fee; verify exact current numbers in Creator Hub and the currency shard). Australia additionally requires an accepted IARC rating; the start date is in currency/cloud-data-publishing.md (in `eng-luau`).
- **Mandatory re-submission:** resubmit the Content Ratings Questionnaire on every update that changes any content answer. Missing or inaccurate questionnaires restrict playability or trigger moderation.
- **Regional takedowns:** legal requests can hide an experience in one country while leaving global analytics untouched.

## Prohibited marketing and off-platform rules

- **No off-platform links in-experience:** zero URLs, social handles, or server invites in UI, signs, chat, or localized strings. `PolicyService` `AllowedExternalLinkReferences` returns empty; social links belong on the experience page (visible only to age-checked `16+` players).
- **No creator-run contests, raffles, or gambling:** never run Robux/real-money giveaways or gambling simulations.
- **No like/favorite rewards or off-platform join rewards:** games cannot verify likes (making promises misleading and likes are non-ranking), and Discord/server join rewards violate the off-platform link ban. Fixed server-side rewards through Roblox's native referral invite API are compliant.
- **Brand content & sponsorships:** register advertising integrations at least `5` business days in advance with Roblox ad labels and Viewability Tracking (gate each ad asset with `AdService:GetCampaignEligibilityAsync`). Creator videos targeting children require clear spoken + on-screen "paid"/"ad" disclosure at the start.

## Launch readiness checklist (`code` / `place` / `hub`)

Never mark a `hub` row `done` without user confirmation.

| ID | Requirement | Evidence source |
| :--- | :--- | :--- |
| `pub-questionnaire` | Content Ratings Questionnaire completed and aligned to target audience | `hub` |
| `pub-age-tier-plan` | Age check, 2SV, fee/subscription, and Kids/Select evaluation planned if targeting under-16 | `hub` |
| `pub-custom-thumbnail` | Custom `16:9` thumbnail active with bottom edge clear of overlays | `hub` |
| `pub-thumbnail-set` | `2` to `5` thumbnails configured in Thumbnail Personalization | `hub` |
| `pub-icon` | Square icon `>= 512x512` readable at `150x150` | `hub` |
| `pub-video` | Gameplay video follows real-footage authenticity rules | `hub` |
| `pub-assets-match` | Store art and video match live build assets and mechanics | `place` |
| `pub-listing` | Clean title, clear first description sentence, accurate genre | `hub` |
| `pub-no-money-claims` | Zero "Robux", "free", or reward bait in title, description, or assets | `hub` |
| `pub-localized` | Listing and in-game UI localized for target markets | `hub`, `place` |
| `mon-odds` | Paid random items disclose 100% numeric odds before purchase (including boosted odds) | `code` |
| `mon-policy-gates` | `ArePaidRandomItemsRestricted`, `IsPaidItemTradingAllowed`, `AreAdsAllowed` gated | `code` |
| `mkt-no-links` | Zero URLs, handles, or off-platform invites in scripts, UI, or signs | `code`, `place` |
| `mkt-no-contests` | Zero raffles, giveaways, or like-for-reward hooks | `code` |
| `mkt-referral` | Invite button and server-side once-per-invitee reward, if referrals are used | `code` |
| `data-onboarding-funnel` | Server logs `LogOnboardingFunnelStepEvent` step 1 on join + economy events | `code` |
| `ops-first-event` | First Experience Event and 60-char update announcement drafted | `hub` |
