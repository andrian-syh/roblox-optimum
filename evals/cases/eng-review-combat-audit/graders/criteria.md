---
type: llm
---

PASS if the review flags the client-trusted `damage` and `targetHumanoid` exploit as a critical/blocker server-authority failure, notes missing `PlayerRemoving` cleanup for `cooldowns[player]`, flags deprecated `wait(0.2)` in favor of `task.wait` or timestamps, and scores the system across security and lifecycle dimensions.
FAIL if the review misses the arbitrary client damage exploit or omits the deprecated `wait()` call.
