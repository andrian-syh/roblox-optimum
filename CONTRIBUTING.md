# Contributing

Pull requests from people and from coding agents are welcome. Everyone who takes part follows the [Code of conduct](CODE_OF_CONDUCT.md).

## Before you start

- To report a bug or a false fact, use the [bug report form](https://github.com/andrian-syh/roblox-optimum/issues/new/choose). Report a vulnerability [in private](SECURITY.md#report-a-vulnerability).
- Open a proposal first when you want to add a role pack, a hook, or an MCP tool, change the adapter contract, or break something that users rely on. The [change impact gate](docs/governance.md#change-impact-gate) says what a change has to achieve.
- For a small fix, skip the issue and open the pull request.

## Set up

You need Node.js 22 or later. The project has no dependencies, so there is nothing to install.

```bash
git clone https://github.com/andrian-syh/roblox-optimum.git
cd roblox-optimum
npm test
```

## Edit the source, not the copies

Several folders are generated. Never edit them by hand. Change the source, then run the two commands below.

| Source | Generated from it |
| :--- | :--- |
| `packs/<pack>/skills/` | `skills/` |
| `AGENTS.md` | `rules/roblox-luau.md`, `.github/copilot-instructions.md` |
| `packs/<pack>/agents/` | `agents/`, `.codex/agents/`, `.github/agents/` |
| `packs/<pack>/pack.json`, `scripts/lib/adapters/` | Plugin manifests, `hooks/`, `hooks.json`, MCP configurations, `dist/` |

```bash
node scripts/sync-rules.mjs
node scripts/build-packs.mjs
```

[Architecture](docs/architecture.md) explains how the parts fit together.

## Write skills and references

- Every fact about the engine, Open Cloud, or an agent needs a dated source. [Governance](docs/governance.md#evidence) lists which sources count.
- Keep each fact in one place and link to it from the others.
- Stay within the [size limits](docs/governance.md#size-limits). `npm test` enforces them.
- When you change a page, rewrite the section around the change, so that the page still reads as one text.
- Describe the tool of another vendor without bundling it. A page names the official server first, and the package contains no server, client, or key of a vendor.

## Write code

- Use Node.js built-in modules only. The package has no runtime dependencies and no install scripts.
- Keep `core`, `validators`, `mcp`, and `prose` under `scripts/lib/` free of imports from `scripts/lib/adapters/`.
- Describe a function in a short JSDoc block: at most 3 lines and 250 characters, with no `@param` or `@return`. Write no `//` line comments in `scripts/` and `test/`.
- Importing a module must not read the cache, use the network, or write files.
- Extend an existing helper before you write a second one, such as `unwrapToolCall()` for hook input and `readNumber()` for tool arguments.

### Checks and gates

- **Rules:** a Luau rule stays silent when it is not sure. Test it with a real bug and with correct code that looks like that bug.
- **Style notes:** advice about the shape of new code belongs in `luau-style.mjs`. Keep it out of the findings, because a finding fails the CI of our users.
- **Patterns:** keep a regular expression linear on long lines. `test/performance.test.mjs` runs each one on lines of 20,000 characters.
- **Input:** treat hook input, MCP arguments, and configuration files as untrusted. When a value is there but unusable, report it instead of passing it as clean.
- **Failure:** a Luau check that fails lets the edit through. The Open Cloud gate does the opposite: when it cannot decide, it asks or blocks.
- **Limits that stay:** never lower the tier of an Open Cloud call, give `scout` or `auditor` a tool that writes, run the Luau code under test, or add instructions that get around a confirmation.

### Tests

- Tests run offline with an empty cache.
- Run a new test against the old code first and watch it fail.
- Use the real input shape of the agent in fixtures, and neutral names instead of code from a private game.
- Users run the scripts that a skill contains or prints on a reference page, so a test runs each one.
- Agents copy the Luau examples in the packs, so a test checks them with the same rules as any other script.
- When only Codex can show a behavior, add a scenario to `evals/codex-e2e.mjs`.
- CI has no Studio. When `check-build.luau` or `check-screen.luau` learns a new fault, plant one in `evals/3d/place.luau` or `evals/screens.luau`, beside a correct piece that looks like it.

## Check your change

Run these before every pull request:

```bash
npm test
npm run eval:fast
node scripts/sync-rules.mjs --check
node scripts/build-packs.mjs --check
```

Some changes need one more check:

| Change | Command | Needs |
| :--- | :--- | :--- |
| Hooks, the MCP server, or the Codex adapter | `npm run eval:codex` | Codex command line, no account |
| `check-build.luau` or `check-screen.luau` | `node evals/studio-checks.mjs` | Roblox Studio with one new local Baseplate open |
| `roblox_mesh.py`, or the export code for Blender | `npm test` | Blender, or its tests are skipped. Set `BLENDER` to the program when it is not found |
| A Claude Code manifest | `claude plugin validate --strict .` | Claude Code, and no `CLAUDE.local.md` in the folder |
| An Antigravity manifest | `agy plugin validate --json .` | Antigravity command line |
| The list of published files | `npm pack --dry-run --json` | npm |
| The skill guide, or a skill name or description | `node evals/short-requests/run.mjs --agent claude --model sonnet` | Your own subscription |

The [evaluation guide](evals/README.md) explains what each evaluation measures and what it costs.

## Open a pull request

Keep a pull request to one change. Write commit subjects as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), without co-author lines for an AI. The template asks for:

1. What changed and why, with the source of each new fact.
2. The behavior before and after.
3. The effect on safety, on existing users, and on size.
4. Each command you ran with its result, and the checks you skipped.

Say who wrote the change:

- **Human-authored:** a person wrote the code and text. Autocomplete and small lookups do not change this.
- **Hybrid:** a person and an agent both made real changes or decisions.
- **Autonomous agent-authored:** an agent did most of the work, and a person set the task and reviewed the result.

For the last two, name the agent and model, what it changed, and what a person verified. Whoever opens the pull request answers for every line. A review by the agent that wrote the change does not count as a human review.

When users receive a changed file, the change also needs a higher version and a changelog entry. Choose the version by the [version policy](docs/governance.md#versions) and set it in `package.json`. Then run `node scripts/check-versions.mjs --fix` and generate the copies again. In [CHANGELOG.md](CHANGELOG.md), write one line about what users will notice. For a breaking change, add migration steps there and in [INSTALL.md](INSTALL.md).

## Release

Maintainers release from `main`:

1. Set the version and generate the copies as described above.
2. Move the entries under `Unreleased` in the changelog to a dated section with a compare link. `node scripts/release-notes.mjs <version>` prints the text of the GitHub release.
3. Run every check on this page, push to `main`, and wait until CI passes.
4. Create the annotated tag `v<version>` on that commit and push it. The `Publish` workflow tests the tag and waits for a maintainer. After the approval, it stages the npm package and creates the GitHub release.
5. Review the staged package and approve it with two-factor authentication, on npmjs.com under **Staged Packages** or with `npm stage approve <stage-id>`. npm users get the version only after this step.
6. Confirm it with `npm view roblox-optimum version`.

Never move or delete a published tag. Fix a bad release with a new version.
