---
name: eng-debug
description: "Diagnoses reported Roblox symptoms down to confirmed root causes before editing code. Use for intermittent bugs, data resets, free-item exploits, missing client objects, duplicate event fires, or Studio-vs-live divergence when no file is named yet."
license: MIT
compatibility: "Roblox Studio, Rojo, Argon, Azul, Luau"
metadata:
  version: "2.1.4"
  pack: "engineering"
allowed-tools: "Read Grep Glob mcp__plugin_roblox-optimum_roblox-optimum__check_luau mcp__plugin_roblox-optimum_roblox-optimum__explain_finding"
effort: high
---

# Roblox symptom debugging

Isolate the failing execution path of a reported symptom before changing any script. Do not patch the first plausible file without reproducing or proving the failing path.

Goal order: confirm root cause, gather narrow evidence, run cheapest probe, hand off cleanly.

## Session invariants (must survive compaction)

```text
ROBLOX DIAGNOSIS - INVARIANT CARD
1  A symptom is not a cause. Nothing is fixed until the failing path is
   named and shown to fail.
2  Ask first: which side owns this state, and does it replicate? Most
   Roblox defects are a client and a server disagreeing about a value.
3  An impossible state means an untrusted input. Ask whether a client
   could have produced it before concluding the code is wrong.
4  Studio is not the game. Play Solo, the Edit VM, absent latency, one
   client, and a higher frame rate each hide or invent failures.
5  Reproduce before editing. When it cannot be reproduced, say so and
   name the evidence that would settle it.
6  Change one thing per probe. Two changes at once forfeit the result.
7  Intermittent means a race, a yield, or a retry. Reach for those three
   before rereading logic that is correct in isolation.
8  Leave no residue. Prints, tags, instances, and test scripts added to
   observe are removed when the answer is found.
9  Never describe what a file contains without opening it. A hypothesis
   about unread code reads exactly like a finding and is not one.
10 Report the cause with the evidence that establishes it. Handing off a
   guess wastes the fix and the review after it.
11 User authority outranks this skill.
```

## Symptom triage

| Symptom pattern | First reference |
| :--- | :--- |
| Frame drops, stutter, climbing server or client memory | [performance.md](../eng-luau/references/performance.md), [device-performance.md](../eng-luau/references/device-performance.md) |
| Saved data reset, rolled back, lost, or duplicated | [patterns/data.md](../eng-luau/references/patterns/data.md) |
| Free items, impossible values, client bypasses | [security.md](../eng-luau/references/security.md), [server-authority.md](../eng-luau/references/server-authority.md) |
| Event fires twice, never, or after player leaves | [patterns/lifecycle.md](../eng-luau/references/patterns/lifecycle.md) |
| Instances missing on client only | [patterns/network.md](../eng-luau/references/patterns/network.md) |
| Works in Studio, fails live (or reverse) | [edge-cases.md](../eng-luau/references/edge-cases.md) and `studio-ops` |
| Throttled request, payload rejected, quota exceeded | [limits-budgets.md](../eng-luau/references/limits-budgets.md) |
| Edits overwritten by sync tool | Hand off to `studio-ops` |

For the full diagnostic loop and stop conditions, read [diagnosis.md](../eng-luau/references/diagnosis.md). Check [false-positives.md](../eng-luau/references/false-positives.md) before flagging expected engine behavior.

## Diagnostic loop

1. Restate the symptom as an observation (what happened, who saw it, where, how often).
2. Establish environment facts (Server Authority, `StreamingEnabled`, community libraries, sync tool, Studio vs live).
3. Identify recent changes (code edits, library updates, engine releases, player count spikes).
4. Form one falsifiable hypothesis and name the cheapest probe to test it.
5. Run **cheapest probe first**, one variable at a time:
   - Read existing console logs, errors, screenshots, and timestamps.
   - Read the owning code path on both sides of any pair (fire/receive, create/destroy).
   - Run a single-client playtest watching the value in question.
   - Run a two-client playtest (via `studio-ops`) whenever remotes, replication, or `StreamingEnabled` are involved.
   - Run a server-side probe emitting structured output on the suspect path.
   - Check live telemetry when the defect appears only at scale or only on players' devices: `studio-ops` reads live errors, sessions, and logs through Open Cloud (report user IDs and aggregates only, never raw player values).
6. Report the confirmed failing path, evidence, and reproduction conditions, then hand off.

## Non-defect outcomes and reporting

Stop without proposing a code fix when evidence proves an exploit (missing server validation), intended behavior under an unstated condition, or a Studio-only artifact (Play Solo, Edit VM, discarded Play-mode edit).

State the cause, evidence, and conditions concisely without writing the fix; naming the failing path is the deliverable. If the cause remains unconfirmed, state that plainly and name the single probe that settles it. Never edit code, remove a user-placed probe, or alter place settings on this skill's initiative. Verify any downstream fix against [review-checklist.md](../eng-luau/references/review-checklist.md).

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Write the confirmed fix | [eng-luau](../eng-luau/SKILL.md) | `skill://roblox-optimum/engineering/eng-luau` |
| Review existing files or score a system | [eng-review](../eng-review/SKILL.md) | `skill://roblox-optimum/engineering/eng-review` |
| Run Studio playtests, sync checks, or Open Cloud reads | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| Profile streaming LODs, VFX overdraw, or audio graphs | `art-world` | `skill://roblox-optimum/art-3d-ugc/art-world` |
| Investigate falling CTR, QPTR, or retention metrics | `data-analytics` | `skill://roblox-optimum/growth-pm/data-analytics` |
