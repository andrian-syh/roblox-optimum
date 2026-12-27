# Evaluations

The tests prove that the code does what it says. The evaluations here show what an agent does with it. They live in the repository only and are not part of the npm package.

| Evaluation | Question it answers | Cost |
| :--- | :--- | :--- |
| [Fast checks](#fast-checks) | Are the packs, skills, and tools complete and connected? | None, offline |
| [Codex end to end](#codex-end-to-end) | Does Codex run the hooks and tools as intended? | None, scripted model |
| [Short requests](#short-requests) | Does an agent open the right skill? | Your subscription |
| [Finished work](#finished-work-with-and-without-the-plugin) | Is the result better with the plugin? | Your subscription |
| [Skill cases and triggers](#skill-cases-and-triggers) | How does one skill do on its own subject? | Model usage |

## Fast checks

```bash
npm run eval:fast
```

This runs in CI and before every commit. It checks that all 6 packs and 15 skills are registered and served by the MCP server, that every link between skills resolves, that the four validators accept good input and reject bad input, and that the case files and trigger queries are well formed.

## Codex end to end

```bash
npm run eval:codex
```

Run it after a change to the hooks, the MCP server, or the Codex adapter, and when a new Codex version comes out. It needs `codex` on the `PATH` and no account.

The script installs the checkout into a temporary Codex home and leaves your own `~/.codex` alone. A local server plays the model and sends prepared tool calls, and `evals/fake-studio.mjs` stands in for Roblox Studio and records which calls arrive. Ten scenarios cover the skill guide, the Luau check on disk and in Studio, the Open Cloud gate, the end of a turn, the MCP server, project settings, the `scout` role, compaction, and a crashed gate. Because the model is scripted, the result says nothing about how well a real model follows the skills.

## Short requests

```bash
node evals/short-requests/run.mjs --agent claude --model sonnet
node evals/short-requests/run.mjs --agent antigravity --model gemini-4-neon-low
```

Run it before a release, and after a change to the skill guide or to the name or description of a skill.

Twelve requests, such as "add a sprint button", each run in a fresh copy of a small game with bugs in it. None of them mentions Roblox. A run ends when a skill opens, at the first edit, or at the answer, and it counts as a hit when the skill fits the request. A skill that the agent asked for but could not open counts as a miss. A run that needs a permission it does not have ends as `denied` and is left out.

`--plugin <folder>` tests another version in Claude Code. Antigravity uses the version you installed, and `--overlay <folder>` adds files to the game, such as a copy of the plugin in `.agents/plugins/roblox-optimum`.

Results of 2026-12-27 for the first ten requests, one run each:

| Agent and model | Release 2.1.6 | Release 2.2.0 |
| :--- | :--- | :--- |
| Claude Code 2.1.346, Sonnet 5.5 | 0 of 10 | 10 of 10 |
| Antigravity 1.6.4, Gemini Neon (Low) | 3 of 10, the other 7 denied | 10 of 10 |

On all twelve requests, Claude Code opened a skill every time and the fitting one in 11. It sent "add a pet that follows the player" to `build-game` instead of `eng-luau`.

## Finished work with and without the plugin

```bash
node evals/with-without/run.mjs --out <folder>
node evals/with-without/run.mjs --task "sprint" --runs 3
```

Run it before a release. One round of all tasks takes about 40 model calls, and the script stops when it reaches your usage limit.

Claude Code completes the ten requests in `tasks.json` in fresh copies of the same game, once with the plugin and once without. Your own settings and instructions are left out. A second model reads the changed files and the last message without knowing which side they come from, and answers four yes-or-no questions about each task. The questions are about what a player or the owner of the game would notice, not about the style this plugin prefers.

`--out` keeps every change, reply, and reason. `--plugin <folder>` tests another version. After a fix, use `--tasks <file>` with new requests, to see whether it helps beyond the tasks it was written for.

Results of 2026-12-27 with Claude Code 2.1.346, two rounds, Sonnet 5.5 for the work and Opus as the judge:

| | With the plugin | Without it |
| :--- | :--- | :--- |
| Saving items and selling coins | 15 of 16 | 9 of 16 |
| The other eight tasks | 55 of 64 | 57 of 64 |
| All ten tasks | 70 of 80 | 66 of 80 |
| Average time for a task | 27 s | 18 s |

The gain is in saved data and purchases. With two rounds, a difference of one or two checks can be chance. The judge also missed one kind of shutdown bug in three scripts, so both totals are slightly high.

These rounds led to the rule `BindToClose ends before a save`. With written guidance alone, one of three later runs saved correctly on shutdown in the task about lost coins. With the rule, all four did.

## Skill cases and triggers

The folders in `evals/cases/` hold 21 prompts for `claude plugin eval`, each with fixed checks and a rubric for a judge model. Set a cost limit, because these runs can be billed:

```bash
claude plugin eval . --trust-plugin --no-publish --max-cost-usd 20
claude plugin eval . --case eng-luau-datastore-shop --runs 1 --ablation none
```

Each skill also has a list of requests that should and should not open it, in `packs/<pack>/skills/<skill>/evals/trigger-queries.json`, with at least 8 of each. This command tests the description of a skill alone, with the hooks turned off:

```bash
node evals/run.mjs --skill eng-debug
```
