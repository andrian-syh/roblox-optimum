# Governance

These are the rules for content and versions. `npm test` enforces every limit on this page that a program can measure.

## Size limits

An agent pays for every page it reads, so each kind of file has a limit:

| File | Limit |
| :--- | :--- |
| Skills in a pack | 1 to 3 |
| `SKILL.md` | 500 lines and 20,480 bytes |
| Skill description | 922 characters |
| Reference page | 25,600 bytes |
| Subagent | 12,288 bytes |
| `rules/roblox-luau.md` | 20,480 bytes |

A skill can use seven frontmatter keys: `name`, `description`, `license`, `compatibility`, `metadata`, `argument-hint`, and `effort`. Leave out `allowed-tools`, because Claude Code asks for permission before it opens a skill that has it.

## Evidence

Every technical claim needs a source from one of three tiers:

- **Tier A:** the engine API dump, Roblox's `openapi.json` for Open Cloud, or a test run in Studio.
- **Tier B:** the official Roblox documentation or the official documentation of an agent, with the date you read it.
- **Tier C:** an established standard, the documentation of a library, or a vendor's own pages about its own tool.

A reference page shows the basis beside the claim: `[Roblox]`, `[Standard]`, `[Vendor]`, or `[Heuristic]`. A claim about a new API without a Tier A or Tier B source gets `[Verify]` or `[UNVERIFIED]`.

Write an open point as the step the reader takes, such as "read the terms of the current plan before a release". What you opened, ran, or skipped while writing belongs in the pull request.

## Change impact gate

A change to a skill, rule, or validator has to do at least one of these:

- catch a real bug or exploit
- improve the result of an evaluation
- correct a fact that is out of date
- say the same in fewer bytes

## Writing

Write in plain English with active voice, sentence case headings, and one term for each thing. `npm test` fails on em dashes, en dashes, emojis, decorative arrows, title case headings, and a list of stock phrases. Read the page once more as its reader before you commit, because the test cannot tell whether a sentence helps.

## Versions

`package.json` holds the version, and `node scripts/check-versions.mjs` keeps every manifest and skill in line with it. Install commands never name a version or `@latest`.

The largest change in a release decides which part of `X.Y.Z` goes up:

| Part | When |
| :--- | :--- |
| Patch, `Z` | Corrected facts, rewritten pages, new or adjusted rules, and small improvements |
| Minor, `Y` | Something new, such as a skill, pack, MCP tool, or supported agent, or a large change to how an existing part behaves |
| Major, `X` | Users have to change something, such as a renamed or removed skill or command |
