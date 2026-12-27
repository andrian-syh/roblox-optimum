# Plugin evaluations

Roblox Optimum runs five evaluation layers: deterministic offline checks via `npm run eval:fast`, the real Codex CLI with a scripted model via `npm run eval:codex`, short requests with a real model via `evals/short-requests/run.mjs`, finished work with and without the plugin via `evals/with-without/run.mjs`, and live model two-arm comparisons via `claude plugin eval` and `evals/run.mjs`.

`package.json` excludes `evals/`, `skills/*/evals`, and `packs/*/skills/*/evals` from the published npm package.

## Fast deterministic suite (`npm run eval:fast`)

Run offline checks in CI and before commits:

```bash
npm run eval:fast
```

`evals/run.mjs --fast` executes all pack definitions under `evals/packs/*.eval.json` and verifies:

- Pack and marketplace registration for all 6 role packs (`core`, `engineering`, `art-3d-ugc`, `ui-2d`, `design-economy`, `growth-pm`).
- MCP `skills/list`, `skills/get`, and `skill://` resource reads for all 15 skills with SHA-256 digests.
- Reachability of every `## Connected skills` hand-off URI across skills.
- Positive and negative validator fixtures for `luau`, `open-cloud`, `ugc-assets`, and `ui-a11y`.
- Trigger query schema, positive/negative counts, and uniqueness across all 15 `trigger-queries.json` files.
- Case and grader frontmatter validity for all two-arm cases under `evals/cases/`.

## Codex end-to-end suite (`npm run eval:codex`)

Run it after a change to the Codex adapter, the hooks, or the MCP server, and when a new Codex version comes out:

```bash
npm run eval:codex
```

`evals/codex-e2e.mjs` installs the checkout into a temporary Codex home, so your own `~/.codex` stays untouched. It needs `codex` on the `PATH` and no account: a local server plays the model and sends scripted tool calls, and `evals/fake-studio.mjs` stands in for Roblox Studio and logs which calls get through. The suite covers the skill guide, the Luau check, the reminder at the end of a turn, the Open Cloud gate, the MCP server, project settings from a subfolder, the `scout` role, compaction, and a crashed gate. It proves what Codex does with the plugin, not how well a model follows the skills.

## Short requests (`evals/short-requests/run.mjs`)

Run it before a release, and after a change to the skill guide, a skill name, or a description. It uses the quota of your own subscription:

```bash
node evals/short-requests/run.mjs --agent claude --model sonnet
node evals/short-requests/run.mjs --agent antigravity --model gemini-4-neon-low
```

Twelve requests such as "add a sprint button" run in fresh copies of the small game in `evals/short-requests/game/`. A run stops once a skill opened, at the first edit, or at the answer, and counts when the skill fits the request. A skill the agent asked for but could not open ends as `refused` and counts as a miss. The game holds bugs on purpose. `--plugin <folder>` compares another version in Claude Code. Antigravity uses its installed copy of the plugin, and `--overlay <folder>` adds files to the game, such as a workspace copy under `.agents/plugins/roblox-optimum`. A run that needs a permission it does not have ends as `denied` and does not count.

Measured on 2026-12-27 on the first ten requests, one run each:

| Agent and model | Release 2.1.6 | With the guide |
| :--- | :--- | :--- |
| Claude Code 2.1.346, Sonnet 5.5 | 0 of 10, 2 refused | 10 of 10 |
| Antigravity 1.6.4, Gemini Neon (Low) | 3 of 10, 7 ended as denied | 10 of 10 |

With `build-game` and all twelve requests, Claude Code opened a skill in 12 and the fitting one in 11. It took the pet request to `build-game` instead of `eng-luau`.

## Finished work with and without the plugin (`evals/with-without/run.mjs`)

Run it before a release. It uses the quota of your own subscription, about 40 model calls for each run of all tasks, and stops when the limit is reached:

```bash
node evals/with-without/run.mjs --out <folder>
node evals/with-without/run.mjs --task "sprint" --runs 3
```

Claude Code finishes each request in `tasks.json` in a fresh copy of the same small game, once with the plugin and once without it, and without your own settings and instructions. A second model reads the changed files and the last message, is not told which side it reads, and answers yes or no to four checks. The checks describe what a player or the owner would notice, not the style of the plugin. `--out` keeps every diff, reply, and reason. Compare several runs before you trust a small difference, and use `--tasks <file>` with new requests to see whether a fix helps beyond the tasks it was written for. `--plugin <folder>` measures another version.

Measured on 2026-12-27 with Claude Code 2.1.346, Sonnet 5.5 for the work and Opus as the judge, two runs of each task:

| Checks passed | With the plugin | Without it |
| :--- | :--- | :--- |
| All ten tasks | 70 of 80 | 66 of 80 |
| Saving items and selling coins | 15 of 16 | 9 of 16 |
| The other eight tasks | 55 of 64 | 57 of 64 |
| Average time for a task | 27 s | 18 s |

The gain is in saved data and purchases. The plugin then still missed a shutdown that does not wait for a save that `PlayerRemoving` started. Guidance alone left that bug in 2 of 3 later runs of the task about lost coins, and with the checker rule `BindToClose ends before a save` all 4 runs passed.

## Two-arm plugin evaluation (`claude plugin eval`)

Case directories under `evals/cases/` follow the `claude plugin eval` layout (`prompt.md` + `graders/*.md`) and cover all 6 role packs and 10 user roles. Each case pairs deterministic graders (`tool_used`, `regex`) with an `llm` rubric, marking plugin-specific checks `arm: with-only`.

Run the two-arm suite from the plugin root against a no-plugin baseline:

```bash
claude plugin eval . --trust-plugin --no-publish --max-cost-usd 20
```

Run a single case while iterating on a skill or rubric:

```bash
claude plugin eval . --case eng-luau-datastore-shop --runs 1 --ablation none
```

## Trigger routing suite (`evals/run.mjs`)

Each skill carries labelled trigger prompts at `packs/<pack>/skills/<skill>/evals/trigger-queries.json` (synced to `skills/<skill>/evals/trigger-queries.json`). To measure standalone skill-description routing with hooks disabled:

```bash
node evals/run.mjs --skill eng-debug
node evals/run.mjs --runs 3 --model sonnet
```

`scripts/audit.mjs` enforces the 922-character description limit and requires at least 8 positive and 8 negative queries per skill.
