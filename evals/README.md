# Plugin evaluations

Roblox Optimum runs two evaluation layers: deterministic offline checks via `npm run eval:fast`, and live model two-arm comparisons via `claude plugin eval` and `evals/run.mjs`.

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
