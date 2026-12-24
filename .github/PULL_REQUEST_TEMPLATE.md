<!-- Full rules: https://github.com/andrian-syh/roblox-optimum/blob/main/CONTRIBUTING.md -->

## What changed and why

<!-- One change per pull request. Link the issue, and give a dated source for any engine, Open Cloud, or agent host fact. -->

## Behavior before and after

## Effects on safety, compatibility, and size

<!-- Open Cloud gate, subagent permissions, existing users, and tokens or bytes added. Write "None" when there are none. -->

## Verification

<!-- Paste each command you ran with its result, and name the checks you did not run. -->

## Authorship

<!-- Keep one line. For the last two, name the tool and model, what the agent changed, and what a human checked. -->

- Human-authored
- Hybrid
- Autonomous agent-authored

## Checklist

- [ ] A human reviewed the full diff.
- [ ] `npm test` and `npm run eval:fast` pass.
- [ ] `node scripts/sync-rules.mjs --check` and `node scripts/build-packs.mjs --check` pass, and no generated file was edited by hand.
- [ ] A new rule or gate has a test that fails without it.
- [ ] Shipped files changed: the version is raised, and `CHANGELOG.md` describes the change for users.
- [ ] The diff holds no secrets, private paths, or private game code.
