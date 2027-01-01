# Evaluations

The tests prove that the code does what it says. The evaluations show what an agent does with it. You find them only in the repository, because the npm package leaves them out.

| Evaluation | Question it answers | Cost |
| :--- | :--- | :--- |
| [Fast checks](#fast-checks) | Are the packs, skills, and tools complete and connected? | None, offline |
| [Studio checks](#studio-checks) | Do `check_build` and `check_screen` name planted faults and nothing else? | None, with Studio open |
| [Codex end to end](#codex-end-to-end) | Does Codex run the hooks and tools as intended? | None, scripted model |
| [Short requests](#short-requests) | Does an agent open the right skill? | Your subscription |
| [Finished work](#finished-work-with-and-without-the-plugin) | Is the result better with the plugin? | Your subscription |
| [3D work](#3d-work) | Which faults do models and builds keep? | Your subscription |
| [Skill cases and triggers](#skill-cases-and-triggers) | How does one skill do on its own subject? | Model usage |

Until 2027-01-01, the runners for short requests and finished work started Claude Code without the plugin's MCP server. Their results on this page are all from before that. They show what the skills and hooks do, without tools such as `check_luau`. All runners now load the server, and a run that starts without it does not count.

## Fast checks

```bash
npm run eval:fast
```

CI runs these checks, and so should you before every commit. They confirm that the MCP server serves all 6 packs and 15 skills, that every link between skills resolves, that the validators accept good input and reject bad input, and that the case files and trigger queries are well formed.

## Studio checks

```bash
node evals/studio-checks.mjs
```

Run this after a change to `check-build.luau` or `check-screen.luau`, because CI has no Studio. Open one new local Baseplate and no other place. In about ten seconds, the script builds a small town and three screens with planted faults, then a correct town and four correct screens that look like them, and compares what the checks say. It leaves the place as it was.

## Codex end to end

```bash
npm run eval:codex
```

Run this after a change to the hooks, the MCP server, or the Codex adapter, and when a new Codex version comes out. You need `codex` on the `PATH` but no account.

The script installs the checkout into a temporary Codex home and leaves your own `~/.codex` alone. A local server takes the place of the model and sends prepared tool calls. `evals/fake-studio.mjs` stands in for Roblox Studio and records which calls arrive. Ten scenarios cover the skill guide, the Luau check on disk and in Studio, the Open Cloud gate, the end of a turn, the MCP server, project settings, the `scout` role, compaction, and a crashed gate. Because the model is scripted, the result does not show how well a real model follows the skills.

## Short requests

```bash
node evals/short-requests/run.mjs --agent claude --model sonnet
node evals/short-requests/run.mjs --agent antigravity --model gemini-4-neon-low
```

Run this before a release, and after a change to the skill guide or to the name or description of a skill.

The agent gets twelve requests, such as "add a sprint button", each in a fresh copy of a small game with bugs in it. None of the requests mentions Roblox. A run ends when a skill opens, at the first edit, or at the answer. It is a hit when the skill fits the request, and a miss when the agent asked for a skill but could not open it. A run that needs a permission it does not have ends as `denied` and is not counted.

To test another version in Claude Code, pass `--plugin <folder>`. Antigravity uses the version you installed. To change that, add files to the game with `--overlay <folder>`, such as a copy of the plugin in `.agents/plugins/roblox-optimum`.

We ran the first ten requests once each on 2026-12-27:

| Agent and model | Release 2.1.6 | Release 2.2.0 |
| :--- | :--- | :--- |
| Claude Code 2.1.346, Sonnet 5.5 | 0 of 10 | 10 of 10 |
| Antigravity 1.6.4, Gemini Neon (Low) | 3 of 10, the other 7 denied | 10 of 10 |

On all twelve requests, Claude Code opened a skill every time, and in 11 of them the fitting one. It answered "add a pet that follows the player" with `build-game` instead of `eng-luau`.

## Finished work with and without the plugin

```bash
node evals/with-without/run.mjs --out <folder>
node evals/with-without/run.mjs --task "sprint" --runs 3
```

Run this before a release. One round of all tasks takes about 40 model calls. If you reach your usage limit, the script stops.

Claude Code works on the ten requests in `tasks.json`, each in a fresh copy of the same game, once with the plugin and once without. Your own settings and instructions are left out. A second model then reads the changed files and the last message, without knowing which side they come from, and answers four yes-or-no questions about each task. The questions are about what a player or the owner of the game would notice. They leave out the style that this plugin prefers.

`--out` keeps every change, reply, and reason, and `--plugin <folder>` tests another version. After a fix, try new requests with `--tasks <file>` to see whether the fix helps beyond the tasks it was written for. `design-tasks.json` has three such requests about structure. They show whether the next quest, item, or pet is one more entry of data.

We ran two rounds for each column with Claude Code 2.1.346, with Sonnet 5.5 for the work and Opus as the judge. The first two columns are from 2026-12-27 and the last one is from 2026-12-30:

| | Without the plugin | Release 2.2.0 | Release 2.2.2 |
| :--- | :--- | :--- | :--- |
| Saving items and selling coins | 9 of 16 | 15 of 16 | 13 of 16 |
| The other eight tasks | 57 of 64 | 55 of 64 | 60 of 64 |
| All ten tasks | 66 of 80 | 70 of 80 | 73 of 80 |
| Average time for a task | 18 s | 27 s | 36 s |

The plugin helps with saved data and purchases. In two rounds, a difference of one or two checks can be chance, so treat 2.2.0 and 2.2.2 as equal. The totals are slightly high, because the judge missed one kind of shutdown bug in three scripts. We measured 2.2.2 shortly before it was finished.

Two rules came out of these runs. The first is `BindToClose ends before a save`. In the task about lost coins, one of three runs saved correctly on shutdown with written guidance alone. With the rule, all four did.

The second is `UpdateAsync ignores the stored data`, which came after the table. On 2027-01-01 we ran the three tasks that save coins or items again, four times each. Before the rule, 7 of 8 saves overwrote the stored data without looking at it. With the rule, 1 of 12 did. The checks stayed level, at 43 of 48 against 29 of 32 before. Only two of the twelve used a full session lock. Most others merge with what is stored or add to it, which still leaves small gaps when two servers hold the same player.

On 2026-12-30 we ran `design-tasks.json` with the same agent and models. Release 2.2.1 worked on 13 tasks. We tried the style notes of 2.2.2 on 22 tasks while we wrote them, and the last 13 of those also had the reminder for new scripts:

| | Release 2.2.1 | Style notes of 2.2.2 |
| :--- | :--- | :--- |
| New scripts without an open style note | 11 of 26 | 36 of 43 |
| Another quest needs one more entry only | 1 of 7 | 8 of 10 |
| A quest pays only once | 5 of 7 | 5 of 10 |
| The four checks on pets | 8 of 12 | 12 of 24 |
| All checks | 32 of 52 | 57 of 88 |

With the notes, more scripts have the same shape, and a new quest usually needs only data. The rest of a feature did not get better. The total stayed at about 6 in 10, agents still leave functions and fields that nothing uses, and a task takes 10 to 30 seconds longer. Before the notes, we tried written design rules alone, and they helped in none of five quest runs.

## 3D work

```bash
node evals/3d/run.mjs --out <folder> --side none --side new=<plugin folder>
node evals/3d/run.mjs --out <folder> --tool studio --side new=<plugin folder>
node evals/3d/run.mjs --out <folder> --side new=<plugin folder> --rescore
```

An agent makes the models of `evals/3d/tasks.json` in Blender, or builds in Studio, and a script counts the faults in the result. `score.py` and `build.py` share no code with the checks that the plugin ships, so one mistake cannot hide in both. `judge.mjs` lets a model compare pictures of two sides. You need Blender. The tasks for Studio also need one new local Baseplate and no other open place, because every run clears it.

On 2027-01-01, Claude Code 2.1.346 with Sonnet 5.5 did the practice tasks with release 2.2.2 and without the plugin:

| | Release 2.2.2 | Without the plugin |
| :--- | :--- | :--- |
| Five models in Blender | 8 faults in 255 checks, 15 runs | 15 in 85, 5 runs |
| House, obby, and lobby in Studio | 9 faults in 84 checks, 9 runs | 2 in 28, 3 runs |

In Blender, the written rules for export removed wrong scale, pivots, and facing. In Studio, 2.2.2 showed no advantage. Every fault there was a part in the air, a flickering face, or a part left far below the map. The agents looked at screenshots, and none of the five sessions we read had checked for these. No agent opened a reference page in Studio.

`check_build` and `roblox_mesh.py` come from these results. Run on the same models and builds, they name the faults of these kinds that the scorer found, and some that it had missed. To see what the checks change in the work of an agent, run both sides again, and then the tasks that were kept aside with `--set held-out`.

## Skill cases and triggers

`evals/cases/` has 21 prompts for `claude plugin eval`, each with fixed checks and a rubric for a judge model. These runs can be billed, so set a cost limit:

```bash
claude plugin eval . --trust-plugin --no-publish --max-cost-usd 20
claude plugin eval . --case eng-luau-datastore-shop --runs 1 --ablation none
```

Each skill also has a file `packs/<pack>/skills/<skill>/evals/trigger-queries.json`, with at least 8 requests that should open the skill and at least 8 that should not. This command tests the description of one skill, with the hooks turned off:

```bash
node evals/run.mjs --skill eng-debug
```
