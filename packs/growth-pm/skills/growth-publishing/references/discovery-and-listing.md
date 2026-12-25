# Discovery surfaces, store listing, and growth levers

Optimize organic discovery, store conversion, and LiveOps reach using signals Roblox actually measures.

## Discovery surfaces

| Surface | Selection mechanism | Notes |
| :--- | :--- | :--- |
| Home: Recommended for You | Two-stage Retrieval + personalized Ranking over moving 28-day window | Evaluates **per-player averages** of organic RFY users only; custom thumbnail mandatory |
| Discover charts | Aggregated stats with country/device filters (Top Trending, Up-and-Coming, Top Earning, Top Playing Now) | Ranking formula unpublished |
| Standout Games | Human curation by Roblox for gameplay/visual novelty | Creator nomination via survey |
| Search | Semantic matching across supported languages | Exact title match via double quotes |
| Sponsored, Friends, Notifications, Details page | Traffic drivers only | Excluded from RFY ranking averages; accelerate initial consideration only |

## Recommended for You (RFY) core signals

1. **Qualified Play-Through Rate (QPTR):** share of Home impressions that convert into qualified plays (also drives Thumbnail Personalization winners).
2. **First-play bounce rate (negative signal):** players exiting within `0-60s` or `61-180s`.
3. **Play days per player:** average active days across `D1`, `D2-7`, and `D8-28`.
4. **Playtime per player:** capped at `60` minutes per player per experience per day.
5. **Intentional co-play days:** friend joins, invites, private servers, and reserved-server group sessions.
6. **Spend days and Robux spent per player:** alongside qualified play sessions (filtering accidental clicks).

- **Non-signals:** likes, dislikes, favorites, raw click-through without play-through, update cadence count, and dashboard benchmark bands do not rank experiences directly.
- **Recovery:** moving windows let an experience recover impressions automatically once onboarding and retention improve.

## Store listing metadata and assets

- **Title:** concise, zero repeated spam words, at most `1` or `2` emoji; avoid renames once players recognize the brand.
- **Description:** state what the experience is and what players do in the first sentence; include relevant keywords once without stuffing; localize for each target market.
- **Genre & subgenre:** match true gameplay (changeable once every `30` days per the docs, though creators report 3 months; mis-tagging causes early bounces and reclassification).
- **Reduced exposure triggers:** metadata promising currency/rewards ("Robux!", "free"), misleading claims, or near-clones trigger a daily Creator Dashboard exposure warning (recoverable on update).
- **Thumbnails & video:** up to `10` items on the details page (`16:9`, `1920x1080`, `< 3 MB` for Personalization); activate `2` to `5` thumbnails in Thumbnail Personalization (include the incumbent winner in new tests). Video uploads cap at `3` per month (rejected uploads count), are hidden on Xbox/PlayStation/VR, and must show real in-game footage without voice-over, lyrics, or promo overlays.

## Ads Manager, Events, and Notifications

- **Ads Manager:** traffic accelerates discovery consideration only; ad players are excluded from RFY ranking. Automated bidding sets bids from daily or lifetime budget; data can lag `48` hours (`24`h learning phase, `30`-day attribution; recent audience requires `10,000` recent players, lapsed requires `20,000`). If metrics fail to improve after `3` to `5` days, stop spend and fix onboarding before scaling. New under-16 experiences spend initial weeks testing with `16+` audiences, making a Roblox Kids and Select campaign useful for crossing the threshold. Goals: All plays, Only longer plays (Beta), Earnings, and Roblox Kids and Select.
- **Search placement:** Ads Manager campaigns show automatically on Home and in search results; see currency/cloud-data-publishing.md (in `eng-luau`).
- **Experience Events, Updates, & Notifications:** up to `10` active/upcoming events (with up to `5` event thumbnails each, able to deep-link into non-start places; `1,000+` RSVPs in week 1 can enter Trending Events; submit off-platform featuring `7+` days ahead); update announcements cap at `60` characters once every `3` days; Experience Notifications unlock at `100+` visits (`13+` opted-in users, max 1/player/day, `99` chars; a send can be scheduled with `payload.scheduleTime`, at most 3 pending per player, and cancelled before delivery); `5` free badges/day.
- **Payout programs:** Creator Rewards pays for Daily Engagement (Active Spenders playing `>= 10` min among first 3 games of the day) plus Audience Expansion (requires ID verification and `100+` daily players over `60` days); `Roblox Plus` sign-ups via `PromptRobloxSubscriptionPurchase` and `PromptRobuxTransferAsync` share revenue; `DevEx` requires `>= 30,000` Earned Robux (check currency shard for current rates and the U.S. move to Roblox Wallet).

## When impressions fall

Check the four official causes before assuming a code bug: (1) your own update changed gameplay, onboarding, or performance; (2) the recommendation system updated; (3) seasonal Home traffic shifted (Saturday peaks, school/holiday shifts); or (4) a competing experience holds the same audience better. A drop immediately after an ad campaign ends reflects campaign players leaving, not a ranking penalty.

## First 90 days plan

| Days | Goal | Actions | Read |
| :--- | :--- | :--- | :--- |
| `-14` to `0` | Ready to test | Complete launch checklist, playtest first session, prep `3-5` thumbnails, video, `10+` ad creatives | Error and crash reports |
| `0` to `7` | Trigger retrieval | Run small broad test campaign (or the Roblox Kids and Select goal if under-16 eval pending); invite community | Cost per play, first-session retention, QPTR |
| `3` to `10` | Fix before scaling | Stop spend if flat after `3-5` days and fix largest funnel drop | Daily cohort D1, onboarding funnel |
| `7` to `30` | Prove D1 and D7 | Scale only while cost per play stays below expected earnings; ship first small update and event | D1/D7 vs similar-games band, ARPDAU |
| `30` to `60` | Hold days 8 to 28 | Minor updates every `2-4` weeks; refresh thumbnails keeping incumbent winner; submit events `7+` days early | Days 8-28 play days, co-play, exposure banner |
| `60` to `90` | Scale winners | Run `Experiments` near `1,000+` DAU; consider Managed Pricing, lapsed campaigns, major update | ROAS, D30, Creator Rewards |
