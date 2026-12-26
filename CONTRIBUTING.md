# Contributing to Roblox Optimum

Maintenance status: Maintained.

Contributions from human developers and coding agents are welcome. Keep every change reviewable, narrowly scoped, verified by tests, and compatible with existing users. Everyone who takes part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Authorship and provenance

Select one authorship category in every pull request description:

- **Human-authored**: a human wrote the substantive code, rules, and prose. Autocomplete, formatting, and small lookups do not change this category.
- **Hybrid**: both a human and one or more coding agents made substantive changes or design decisions.
- **Autonomous agent-authored**: a coding agent produced the main implementation and tests while a human specified the task and reviewed the diff.

For hybrid or autonomous agent pull requests, disclose the agent tool and model when known, what the agent changed, what a human verified directly, and any checks not run. Never present automated output reviewed only by its own generator as independently human-verified. The submitting human remains accountable for every changed line in the diff.

## Scope and reviewability

Open a GitHub issue before adding a new role pack, changing adapter contracts, adding hooks or MCP tools, or introducing breaking manifest changes. Keep pull requests focused on one change without unrelated formatting or drive-by rewrites.

Include four items in every pull request description:

1. What changed and why, including a dated Tier A or Tier B source for any engine, Open Cloud, or harness behavior rule in [Governance](docs/governance.md).
2. Observable behavior before and after the change.
3. Safety, compatibility, and token or file-size effects.
4. Exact verification commands run and their observed results.

Use [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) subject lines with no AI co-author trailers.

## Safety and side effects

Contributions must preserve every repository safety boundary:

- Keep the Open Cloud Tier `R`, `W`, `X`, and `deny` firewall (`scripts/lib/validators/open-cloud.mjs`) intact; adapters map tool names onto the gate without lowering tiers.
- Keep both subagents (`scout` and `auditor`) read-only on every host: no shell, edit, or inherited MCP tools in Antigravity, a ruleset that starts with a blanket deny in OpenCode V2, and explicit instructions in Codex, which has no tool list for a role.
- Keep all validators (`luau`, `ugc-assets`, `ui-a11y`) static and offline; never execute analyzed Luau or inspect private user credentials outside test fixtures.
- Guide third-party tools and never bundle them: no vendor server, client, or key enters the package, and a page names the vendor's official server first.
- Never write instructions, scripts, or fixtures that bypass confirmations, alter unrelated global user files, or upload probe assets to Open Cloud.

## Hooks, scripts, and evaluations

- Runtime code must use Node.js 22+ built-in modules only with zero npm runtime dependencies and zero install lifecycle scripts.
- Keep `scripts/lib/core/`, `scripts/lib/validators/`, `scripts/lib/mcp/`, and `scripts/lib/prose/` decoupled from `scripts/lib/adapters/`, including dynamic `import()` (enforced by `scripts/audit.mjs`). Add a new audit check to the module under `scripts/audit/` that owns its concern.
- Keep lint hooks fail-open on malformed input and `EPIPE`, keep the Open Cloud gate fail-closed on malformed input, internal errors, crashes, and timeouts (ask or deny in the script, `onFailure: "block"` in the hook manifest), isolate session state per conversation ID, and add zero tokens when edited code is clean.
- Use short JSDoc comments (`<= 3` lines, `<= 250` characters, no `@param` or `@return` tags, and no `//` line comments) in `scripts/` and `test/`.
- Evaluations under `evals/` run without billed API calls: `npm run eval:fast` offline, and `npm run eval:codex` against the real Codex CLI with a scripted model. `evals/short-requests/run.mjs` measures skill use, and `evals/with-without/run.mjs` compares finished work, with a real model on your own subscription. Add a scenario to `evals/codex-e2e.mjs` for behavior that only Codex can show. Live `claude plugin eval` runs require an explicit cost cap (`--max-cost-usd`).

## Code standards

Each rule below comes from a defect the test suite now guards, and names the helper or test that enforces it, so a new module meets the same bar as the ones beside it.

- Regular expressions: anchor a repeated identifier match at a word start with `wordContaining()` (`catalog.mjs`) instead of `\w*X\w*`, and keep every pattern linear on long lines. `test/performance.test.mjs` times each catalog pattern on 20,000-character lines.
- Trust boundaries: treat hook stdin, MCP arguments, tool specs, and config files as untrusted. Check types before use, read numbers with `readNumber()` and choices with `readChoice()` (`validators/spec-values.mjs`), and report a present but unusable value as `invalid-value` instead of passing it as clean.
- Security gates: when the Open Cloud gate cannot reach a decision, it asks or denies. Parse failures, thrown errors, unknown paths, and adapter replies that do not block all end in an ask (`blocksCall()` in `hooks-handler.mjs`), or in a denial on a host whose hook cannot ask.
- Shared helpers: read files, unwrap tool calls (`unwrapToolCall()`), guard stdout (`guardStdoutPipe()`), and convert agents (`adapters/shared/`) through the existing helper. Extend it instead of writing a second copy.
- Data ownership: pack metadata lives in `pack.json`, an agent's tier in its frontmatter, and rules in `catalog.mjs`. Adapters and scripts read them and never keep a parallel list.
- Side effects: importing a module never reads the user's cache, touches the network, or writes files. The CLI, MCP server, and OpenCode plugin load the live overlay with `loadOverlayOnce()`.
- Build tooling: report a malformed pack, an unreadable file, or a stale generated file with its path; never skip it.
- Published scripts: a script printed in a reference page is shipped code. Extract it from the page in a test and run it, as `test/image-intake.test.mjs` does.
- Tests: give every gate a negative test that fails when the check is removed, every new rule a lookalike negative, and every fixture the real host payload shape. Tests run offline against an empty cache (`test/setup.mjs`). Run a new test against the old code first to prove it catches the bug, and restore files from a copy, never with `git checkout -- <file>`.

## Compatibility and breaking changes

Source definitions under `packs/`, `AGENTS.md`, and adapter modules generate synced copies under `skills/`, `rules/roblox-luau.md`, `.github/copilot-instructions.md`, and `.github/agents/`, and compiled outputs under root manifests, `agents/`, `.codex/agents/`, and `dist/`. Never hand-edit generated files.

Whenever a pull request modifies shipped files (`packs/`, `skills/`, `agents/`, `scripts/`, `hooks/`, `hooks.json`, `.claude-plugin/`, `.antigravity-plugin/`, `.agents/`, `.codex/`, `plugin.json`, `mcp.json`, `mcp_config.json`, `.mcp.json`, `.lsp.json`, `AGENTS.md`), bump `"version"` in `package.json`, add user-facing entries under [CHANGELOG.md](CHANGELOG.md), and regenerate artifacts:

```bash
node scripts/check-versions.mjs --fix
node scripts/sync-rules.mjs
node scripts/build-packs.mjs
```

Breaking changes to skill names, CLI commands, or plugin manifest paths require a GitHub issue, a migration section in [CHANGELOG.md](CHANGELOG.md), and updated install steps in [INSTALL.md](INSTALL.md).

## Development setup and verification

Clone the repository with Node.js 22 or newer on `PATH`:

```bash
git clone https://github.com/andrian-syh/roblox-optimum.git
cd roblox-optimum
node --version
```

Run the full deterministic verification suite before opening a pull request:

```bash
npm test
npm run eval:fast
npm run eval:codex
node scripts/sync-rules.mjs --check
node scripts/build-packs.mjs --check
claude plugin validate --strict .
agy plugin validate --json .
```

`npm run eval:codex` needs the Codex CLI on `PATH` and no account; it installs the checkout into a temporary Codex home and leaves yours untouched. Inspect package contents with `npm pack --dry-run --json` to confirm no `test/`, `evals/`, or `bin/` files ship in the tarball. Report skipped checks explicitly and never extrapolate unrun commands as passes.

## Releasing

Maintainers release from `main`:

1. Choose the version by the [release policy](docs/governance.md#release-and-version-policy), and bump and regenerate as in [Compatibility and breaking changes](#compatibility-and-breaking-changes).
2. Move the entries under `Unreleased` in [CHANGELOG.md](CHANGELOG.md) to a dated section with a compare link. Preview the GitHub release text with `node scripts/release-notes.mjs <version>`.
3. Run the full verification suite, push to `main`, and wait for CI to pass.
4. Create an annotated tag `v<version>` on that commit and push the tag. The `Publish` workflow tests it, stages the package on npm with provenance, and creates the GitHub release from the changelog section.
5. Review the staged package, then approve it with two-factor authentication on npmjs.com under **Staged Packages** or with `npm stage approve <stage-id>`. Users get nothing from npm before this step.
6. Confirm the result with `npm view roblox-optimum version`.

Never move or delete a published tag. Fix a bad release with a new patch version.

## Documentation and pull request checklist

Keep documentation examples safe to copy with neutral fixtures and read-only previews. Rewrite the section a change touches so the page still reads as one text, and follow the [wording of open points](docs/governance.md#evidence-tiers). A pull request is ready for review when:

- Authorship is disclosed accurately and a human reviewed the full diff.
- `npm test`, `npm run eval:fast`, `sync-rules.mjs --check`, and `build-packs.mjs --check` exit `0`.
- A change to the Codex adapter, the hooks, or the MCP server also passes `npm run eval:codex`.
- `scripts/audit.mjs` reports zero broken links, zero context-budget overruns, and zero `prose-audit` violations.
- Manifest and skill versions are locked in `package.json` via `check-versions.mjs` and user-visible changes appear in [CHANGELOG.md](CHANGELOG.md).
- Any non-trivial architecture or governance change aligns with [Architecture](docs/architecture.md) and [Governance](docs/governance.md).
