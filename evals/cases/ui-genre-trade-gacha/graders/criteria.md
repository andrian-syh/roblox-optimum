---
type: llm
---

PASS if the reply shows every outcome with numeric odds summing to 100 percent before purchase (an "Info" or "Details" control is acceptable, a bare icon is not), updates odds when pity or boosts change them, checks `PolicyService` for restricted players, and for trades clears both acceptances on any change, confirms with a cancellable countdown, and lets the server validate and commit both sides at once.
FAIL if it rolls the result on the client, hides odds behind an unlabeled icon, or lets the client decide the trade.
