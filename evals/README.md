# Plugin evaluations

Roblox Optimum runs three evaluation layers: deterministic offline checks via `npm run eval:fast`, the real Codex CLI with a scripted model via `npm run eval:codex`, and live model two-arm comparisons via `claude plugin eval` and `evals/run.mjs`.

`package.json` excludes `evals/`, `skills/*/evals`, and `packs/*/skills/*/evals` from the published npm package.

## Fast deterministic suite (`npm run eval:fast`)

Run offline checks in CI and before commits:

```bash
npm run eval:fast
```

`evals/run.mjs --fast` executes all pack definitions under `evals/packs/*.eval.json` and verifies:

- Pack and marketplace registration for all 6 role packs (`core`, `engineering`, `art-3d-ugc`, `ui-2d`, `design-economy`, `growth-pm`).
- MCP `skills/list`, `skills/get`, and `skill://` resource reads for all 14 skills with SHA-256 digests.
- Reachability of every `## Connected skills` hand-off URI across skills.
- Positive and negative validator fixtures for `luau`, `open-cloud`, `ugc-assets`, and `ui-a11y`.
- Trigger query schema, positive/negative counts, and uniqueness across all 14 `trigger-queries.json` files.
- Case and grader frontmatter validity for all two-arm cases under `evals/cases/`.

## Codex end-to-end suite (`npm run eval:codex`)

Run it after a change to the Codex adapter, the hooks, or the MCP server, and when a new Codex version comes out:

```bash
npm run eval:codex
```

`evals/codex-e2e.mjs` installs the checkout into a temporary Codex home, so your own `~/.codex` stays untouched. It needs `codex` on the `PATH` and no account: a local server plays the model and sends scripted tool calls, and `evals/fake-studio.mjs` stands in for Roblox Studio and logs which calls get through. The suite covers the Luau check, the Open Cloud gate, the MCP server, project settings from a subfolder, the `scout` role, compaction, and a crashed gate. It proves what Codex does with the plugin, not how well a model follows the skills.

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
