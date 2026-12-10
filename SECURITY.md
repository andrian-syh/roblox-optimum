# Security policy

## Contents

- [Supported versions](#supported-versions)
- [Report a vulnerability](#report-a-vulnerability)
- [Scope](#scope)
- [Security model](#security-model)
  - [Open Cloud gate](#open-cloud-gate)
- [Official distribution channels](#official-distribution-channels)
- [Verify package provenance](#verify-package-provenance)
- [Report impersonation or malicious copies](#report-impersonation-or-malicious-copies)

## Supported versions

Security fixes are released for the current minor version only.

| Version | Supported |
|---|---|
| `1.22.x` | Yes |
| `< 1.22.0` | No. Upgrade to the latest release first. |

## Report a vulnerability

Do not open a public GitHub issue for a security vulnerability.

1. Open the repository's [Security tab](https://github.com/andrian-syh/roblox-optimum/security).
2. Select **Report a vulnerability** to open a private advisory.
3. Include:
   - The `roblox-optimum` version.
   - Your agent host and operating system.
   - The smallest input or steps that reproduce the issue, and its impact.

Only you and the maintainer see the advisory.

What happens next:

- You receive an acknowledgment within 72 hours and a triage update within 7 days.
- The report stays private until a fix is released.
- The fix is announced in [CHANGELOG.md](CHANGELOG.md) and in a GitHub security advisory. You are credited in the advisory unless you ask not to be.

## Scope

In scope:

- The CLI (`roblox-optimum`), the MCP server (`roblox-mcp`), and the Studio MCP proxy (`roblox-studio-mcp-antigravity`).
- The agent hooks, the installer, and the currency sync.
- The skills, rules, and subagent, where their text could make an agent act against the user.

Out of scope:

- A checker finding that is wrong or missing. Report it as a normal [issue](https://github.com/andrian-syh/roblox-optimum/issues).
- Vulnerabilities in an agent host, Roblox Studio, or Node.js itself. Report them to their vendor.
- A copy of this project that was not published from an [official channel](#official-distribution-channels).

## Security model

### Code analysis

- `roblox-optimum --check` and `roblox-mcp` read Luau as plain text. They never execute it.
- The MCP servers communicate over stdio only. Neither opens a network port.

### Dependencies

- The package uses only Node.js built-in modules (Node.js 22 or later).
- It has no npm dependencies and defines no `preinstall` or `postinstall` script.

### File writes

| Command | Writes to |
|---|---|
| `install --global`, `uninstall --global` | The skills, agent, MCP, and hook configuration directories of the agents you target. |
| `install`, `uninstall` in a project | The project's rule files and its Git `pre-commit` hook. |
| `sync` and the background refresh | The local cache only. See [Currency sync](#currency-sync). |
| The Antigravity hooks | Small text files in the system temp directory, one set per conversation: findings waiting to be injected, the Luau files written, and the files a `Stop` hook has already held. |

`install` and `uninstall` never overwrite or remove a file this tool did not write. A file is recognized as its own by the `roblox-optimum` stamp or digest inside it.

### Processes

| Started by | Process | Why |
|---|---|---|
| `install` | `git rev-parse` | To find the project's hooks directory. Arguments are passed as a list, never through a shell. |
| Session start hook | `roblox-optimum sync --quiet`, detached | To refresh a stale cache without delaying the session. |
| `roblox-studio-mcp-antigravity` | The newest `StudioMCP.exe` under `%LOCALAPPDATA%\Roblox\Versions` | To proxy Roblox Studio's own MCP server, refusing break-glass `open_cloud_invoke` calls on the way. |

### Open Cloud gate

Roblox Studio's `open_cloud_invoke` tool calls Roblox Open Cloud with a Studio-managed token that holds only the scopes the user enables under **Assistant** > **Settings** > **MCP Permissions**. Grants are saved per game and per person, and apply to external MCP clients only ([Use Open Cloud with the Studio MCP server](https://create.roblox.com/docs/studio/mcp-open-cloud)). Those scopes are the security boundary. roblox-optimum adds a confirmation step in front of them, not a replacement for them. Studio routes data stores and memory stores through `execute_luau`, which this gate does not inspect.

| Property | Behavior |
|---|---|
| Where it runs | A `PreToolUse` hook in Claude Code and Antigravity, and the Antigravity Studio proxy. Other hosts get the offline `classify_open_cloud_call` tool, which advises but cannot block. |
| How it decides | From the call's method, its endpoint path after normalisation (dot segments, `%`-escapes, query, fragment, and trailing slashes resolved), whether it carries `files`, and its declared `scopes`, which can only raise the tier. It sends no request and reads no response. |
| Decisions | Reads pass, including `POST` calls that only read. Reversible writes ask the user to record a rollback point first; a `GET` that dequeues memory store items counts as a write. Deletes, asset uploads, any call with `files`, messaging publishes, player bans, Luau execution, place version publishes, product and price changes, player notifications, live-server restarts and shutdowns, config publishes, and experiment changes ask as irreversible. Flushing memory stores, changing secrets or asset permissions, changing group memberships or join requests, ad campaign writes, and service-efficiency payments are denied; most of these scopes are grantable, so the deny is roblox-optimum policy. A full URL, another host, an endpoint it does not recognise, or a call with no readable method and endpoint asks as irreversible; for an unknown endpoint the prompt tells the agent to look the path up in Roblox's `openapi.json` first. |
| Files read | `.roblox-optimum.json` at the project root, for `openCloud.devUniverses`. The prompt names the universe in the path and calls one not listed there production. A missing or invalid file lists no dev universes. |
| Opt out | `ROBLOX_OPTIMUM=off` disables the gate along with every other check. |

The gate matches patterns, so a new or renamed Open Cloud endpoint can be classified wrongly. Grant only the scopes a task needs, and treat the gate as a second check.

### Currency sync

`npx roblox-optimum sync`, and the background refresh when a session starts, read the current engine version, API dump, and Luau release.

| Property | Behavior |
|---|---|
| Requests | Read-only HTTPS `GET` to `raw.githubusercontent.com/MaximumADHD/Roblox-Client-Tracker` and `api.github.com/repos/luau-lang/luau/releases/latest`. |
| Limits | 15-second timeout. Responses over 50 MB are refused. |
| Frequency | The background refresh runs when the cache is older than 24 hours, and starts at most once an hour if a sync fails. |
| Cache location | `~/.cache/roblox-optimum/` on every platform (`%USERPROFILE%\.cache\roblox-optimum\` on Windows), or the folder named by `ROBLOX_OPTIMUM_CACHE_DIR`. |
| Writes | Each cache file is replaced in one step, so a second sync never leaves a half-written file. |
| Opt out | Set `ROBLOX_OPTIMUM_OFFLINE=1` to disable every network request. |

The feeds are third-party data, so they are validated before use:

- A version is kept only when it is digits and dots. Anything else is recorded as `unknown`.
- A class or member name is kept only when it is an identifier, so feed text never reaches a regular expression.
- The cache is validated again on every read. Only method and replacement names are taken from it, and patterns, explanations, and the `live-currency.md` page are rebuilt from those names.

## Official distribution channels

`roblox-optimum` is published only through these channels:

- GitHub: [`github.com/andrian-syh/roblox-optimum`](https://github.com/andrian-syh/roblox-optimum)
- npm: [`roblox-optimum`](https://www.npmjs.com/package/roblox-optimum)

Package names to watch:

- Never download a ZIP archive, executable, or browser extension that claims to be `roblox-optimum`.
- The MCP server binary, `roblox-mcp`, ships inside the `roblox-optimum` package. Start it with `npx -y -p roblox-optimum@latest roblox-mcp`. The separate `roblox-mcp` package on npm is not part of this project.

## Verify package provenance

Every npm release is built by [`.github/workflows/publish.yml`](.github/workflows/publish.yml) on GitHub Actions and published with an npm provenance attestation. To verify the packages you installed, run:

```bash
npm audit signatures
```

## Report impersonation or malicious copies

The MIT License allows forks and redistribution. Distributing malware or impersonating this project violates the GitHub and npm terms of service.

If you find a malicious copy:

1. Do not install or run it.
2. Report it to GitHub with **Report repository**, or at [support.github.com/contact/report-abuse](https://support.github.com/contact/report-abuse). For an npm package, use **Report malware** on its npmjs.com page.
3. Tell the maintainer through a private [vulnerability report](#report-a-vulnerability), with the copy's URL.
