<!-- refreshed: 2026-05-17 -->
# Architecture

**Analysis Date:** 2026-05-17

## System Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                      CLI Entry Point                              │
│                   scripts/bin/cli.js                              │
│            scan | check | update | rollback | setup-smapi         │
└──────┬────────────────────────────────┬────────────────────┬─────┘
       │                                │                     │
       ▼                                ▼                     ▼
┌──────────────┐  ┌──────────────────────────────────────┐  ┌────────────┐
│   Detection  │  │         Update Pipeline               │  │  SMAPI     │
│  & Scanning  │  │                                      │  │  Mgmt      │
├──────────────┤  ├──────────────────────────────────────┤  ├────────────┤
│ scanner.js   │  │ checker.js  →  downloader.js         │  │ smapi.js   │
│ detector.js  │  │ updater.js  →  rollback.js           │  │            │
│ manifest.js  │  │ github.js   →  nexus.js              │  │            │
└──────┬───────┘  │ opencli.js  →  scraper.js            │  └────────────┘
       │          └──────────────────────────────────────┘
       │                         │
       ▼                         ▼
┌──────────────────────────────────────────────────────────────────┐
│                      Output Formatting                            │
│              output.js (scan) / output-check.js (check)           │
└──────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| CLI Entry | Parse args, route to command handler, exit codes | `scripts/bin/cli.js` |
| Scanner | Recursive mod directory discovery, manifest detection | `scripts/src/scanner.js` |
| Detector | Steam registry + libraryfolders.vdf game path detection | `scripts/src/detector.js` |
| Manifest Parser | Parse SMAPI manifest.json (BOM, comments, trailing commas) | `scripts/src/manifest.js` |
| Checker | Version comparison (semver + string fallback), orchestrates source checks | `scripts/src/checker.js` |
| GitHub Client | GitHub source detection (3 patterns), release fetching with cache | `scripts/src/github.js` |
| Nexus Client | Nexus source detection, page scraping via OpenCLI browser | `scripts/src/nexus.js` |
| OpenCLI Wrapper | Browser automation: open, click, eval, wait/selector | `scripts/src/opencli.js` |
| Scraper | Version/URL extraction from Nexus page text | `scripts/src/scraper.js` |
| Downloader | GitHub download via fetch, Nexus download via browser + poll | `scripts/src/downloader.js` |
| Updater | Update pipeline: extract, replace, git commit, rollback | `scripts/src/updater.js` |
| Rollback | Git history listing, user-prompted commit selection, git revert | `scripts/src/rollback.js` |
| SMAPI Manager | SMAPI version detection, download, installer extraction, Steam config | `scripts/src/smapi.js` |
| Output (scan) | Table/JSON formatting for scan results | `scripts/src/output.js` |
| Output (check) | Table/JSON formatting for check results | `scripts/src/output-check.js` |

## Pattern Overview

**Overall:** Procedural module-based CLI with async/await orchestration. Each concern is a separate module in `scripts/src/`. The CLI entry point (`scripts/bin/cli.js`) is a thin argument parser that delegates to modules. There is no class hierarchy, DI container, or framework — modules export plain functions consumed by the CLI or by each other.

**Key Characteristics:**
- **CLI-first design:** All operations accessible via `node scripts/bin/cli.js` subcommands with `--json` machine output
- **Module-per-concern:** 14 source modules, each with a single responsibility
- **Skill-wrapped:** The Node.js CLI is invoked by a Claude Code skill (`SKILL.md`) which provides the natural language interface
- **Dual-source architecture:** Mod updates come from either GitHub API (fully automated via `fetch`) or Nexus Mods (via OpenCLI browser automation)
- **Filesystem-heavy:** All state is on disk — mods directory, git repo, download cache, .env config

## Layers

**CLI Layer:**
- Purpose: Parse CLI args, route to handler, format output, set exit codes
- Location: `scripts/bin/cli.js`
- Contains: Arg parsing, subcommand dispatch, summary output
- Depends on: All `scripts/src/` modules
- Used by: `node scripts/bin/cli.js` (direct invocation), `SKILL.md` (via Claude Code triggers)

**Scan & Detection Layer:**
- Purpose: Discover mods directory, game path, installed mods with versions
- Location: `scripts/src/{scanner,detector,manifest}.js`
- Contains: Filesystem traversal, JSON manifest parsing with sanitization
- Depends on: `fs`, `path` (Node built-ins)
- Used by: CLI Layer, Checker Layer

**Source Layer:**
- Purpose: Interact with remote mod sources (GitHub and Nexus)
- Location: `scripts/src/{github,nexus,opencli,scraper}.js`
- Contains: GitHub API integration with disk cache, Nexus page scraping via browser automation, OpenCLI command wrapper
- Depends on: `child_process` (for OpenCLI), Node `fetch`, `fs`
- Used by: Checker Layer, Downloader Layer

**Pipeline Layer:**
- Purpose: Version checking, downloading, updating, rollback
- Location: `scripts/src/{checker,downloader,updater,rollback}.js`
- Contains: Version comparison logic, multi-source download, extract-replace-commit pipeline, git-based rollback
- Depends on: Source Layer, Scan Layer, `semver`, `child_process`
- Used by: CLI Layer

**SMAPI Layer:**
- Purpose: SMAPI lifecycle management (independent pipeline)
- Location: `scripts/src/smapi.js`
- Contains: Version detection from DLL metadata, GitHub release fetching, installer extraction, Windows installer execution, Steam launch config
- Depends on: `child_process` (PowerShell), Node `fetch`, `fs`
- Used by: CLI Layer

**Output Layer:**
- Purpose: Format results for human-readable tables or machine-readable JSON
- Location: `scripts/src/{output,output-check}.js`
- Contains: Column-aligned table formatting, JSON serialization with summary stats
- Depends on: Nothing (pure functions)
- Used by: CLI Layer

## Data Flow

### Primary Request Path (Check → Update flow)

1. **CLI entry** (`scripts/bin/cli.js:40-82`) — parse `check` subcommand, resolve mods directory
2. **Scan mods** (`scripts/src/scanner.js:10-92`) — read Mods directory, recursively find `manifest.json`, parse via `manifest.js`
3. **Determine source** (`scripts/src/checker.js:52-65`) — for each mod, detect GitHub or Nexus source from `update_keys`
4. **Fetch remote version** — GitHub via `github.js:fetchLatestRelease()`, Nexus via `nexus.js:fetchNexusPage()` which delegates to `opencli.js`
5. **Compare versions** (`scripts/src/checker.js:11-30`) — semver comparison with string fallback
6. **Output results** (`scripts/src/output-check.js:35-89`) — table or JSON with per-mod status
7. **On update** (`updater.js`) — download via `downloader.js` (GitHub fetch or OpenCLI browser → poll), extract zip, replace files, git commit
8. **Rollback** (`rollback.js`) — list git history for mod, prompt for commit selection, `git checkout` to revert

### Scan Flow

1. `detectGamePath()` (`detector.js:56-84`) — read Windows registry `HKCU:\Software\Valve\Steam`, parse `libraryfolders.vdf`
2. Return `{steamPath}/steamapps/common/Stardew Valley` or null
3. `scanMods()` (`scanner.js:10-92`) — iterate Mods directory, at each folder: look for `manifest.json` → if missing, recurse one level (for SVE-style nested mods) → parse via `manifest.js:parseManifest()`
4. `parseManifest()` (`manifest.js:36-58`) — read JSON with BOM stripping, comment removal, trailing comma fix; extract `UniqueID`, `Name`, `Version`, `UpdateKeys`

### GitHub Release Flow

1. `detectGitHubSource()` (`github.js:21-40`) — match `update_keys` against 3 patterns: `github:owner/repo`, `https://github.com/...`, `owner/repo`
2. `fetchLatestRelease()` (`github.js:61-169`) — check `.stardew-mod-kit/cache/github-{owner}-{repo}.json` (1h TTL), else `GET https://api.github.com/repos/{owner}/{repo}/releases/latest`, cache result
3. `extractDownloadLink()` (`downloader.js:19-37`) — find `.zip`/`.tar.gz` asset or use `zipball_url`

### Nexus Download Flow

1. `detectNexusSource()` (`nexus.js:14-30`) — match `update_keys` against `Nexus:\d+`
2. `fetchNexusPage()` (`nexus.js:38-67`) — `opencli browser open https://www.nexusmods.com/...`, then `evalInPage('document.body.innerText')` to scrape version
3. Browser download via `downloadNexusMod()` (`downloader.js:67+`) — identify UI path (4 paths documented in `references/nexus-ui-paths.md`), trigger download, poll downloads directory for `.zip` completion with stability detection
4. `waitForDownloadComplete()` (`downloader.js:123-200+`) — poll for new `.zip` files, track size stability, detect `.crdownload` in-progress files, timeout after 120s

**State Management:**
- No persistent runtime state — everything is read from disk per invocation
- Cache: `.stardew-mod-kit/cache/` — GitHub release responses (1-hour TTL)
- Config: `.env` file with `STARDEW_MOD_KIT_DOWNLOAD_DIR` and `STARDEW_MOD_KIT_DOWNLOAD_TIMEOUT`
- Git: Mods directory should be a git repo (for update commits and rollback)

## Key Abstractions

**Mod Object:**
- Purpose: Canonical representation of an installed mod
- Produced by: `scanner.js:scanMods()`, enriched by `checker.js:checkModUpdates()`
- Shape: `{ id, name, version, update_keys, path, folderName }`
- Later extended with: `{ update_status, remote_version, download_url, source_type, source_key }`
- Consumed by: `updater.js`, `rollback.js`, `output.js`, `output-check.js`

**OpenCLI Wrapper:**
- Purpose: Structured browser commands via `opencli` CLI executable
- Location: `scripts/src/opencli.js`
- Key constraint: cmd.exe line length limit (~600 chars) forces JS eval code to be single-line
- Shadow DOM limitation: Nexus Web Components use shadowRoots; OpenCLI structured commands cannot penetrate them, so `evalInPage()` with `element.shadowRoot.querySelector()` is required
- Exports: `runOpencliCommand()`, `openPage()`, `clickElement()`, `waitForSelector()`, `evalInPage()`, etc.

**Update Pipeline (`_impl` registry):**
- Purpose: Dependency injection via module-level object for testability
- Location: `scripts/src/updater.js:5-8`
- Pattern: Internal `_impl = {}` object that exported functions check first; tests can override `_impl.isGitRepo`, `_impl.gitCommit`, etc. without mocking imports

## Entry Points

**CLI Entry (scripts/bin/cli.js):**
- Location: `scripts/bin/cli.js`
- Triggers: Direct Node invocation, Claude Code skill dispatch (via `SKILL.md` triggers)
- Responsibilities: Parse `scan|check|update <mod-name>|rollback <mod-name>|setup-smapi` subcommands, `--path`, `--json`, `--verbose` flags; resolve mods directory via `detector.js` if not specified; call appropriate module; format output; exit with code

**SKILL.md:**
- Location: `SKILL.md`
- Triggers: User says "更新星露谷mod", "check mod updates", "update my mods", etc. (Chinese or English)
- Responsibilities: High-level workflow orchestration — init path discovery, scanning, check, update loop, git commits

## Architectural Constraints

- **Single-threaded:** Node.js event loop with async/await; no worker threads or child processes (except for OpenCLI/git via `execSync`/`spawn`)
- **Global state:** `updater.js` uses module-level `_impl` registry for test DI — mutates module scope, must be reset between tests
- **Windows-primary:** `detector.js` reads Windows registry, `smapi.js` uses PowerShell, `opencli.js` depends on cmd.exe; cross-platform support is minimal
- **OpenCLI dependency:** All Nexus operations require `opencli` CLI installed and Chrome connected via Browser Bridge extension
- **Git dependency:** Update commits and rollback require Mods directory to be a git repository
- **File-extraction coupling:** `downloader.js` handles both GitHub fetch-based downloads and Nexus browser-automation downloads in a single 557-line file — largest module, highest complexity
- **cmd.exe eval limit:** OpenCLI JS eval commands must be single-line and <600 chars (cmd.exe constraint); complex operations must be split across multiple eval calls

## Anti-Patterns

### God Module (downloader.js)

**What happens:** `scripts/src/downloader.js` (557 lines) handles GitHub download, Nexus browser download, zip polling, filesystem helpers — everything related to getting mod files onto disk.
**Why it's wrong:** Mixes two fundamentally different download mechanisms (fetch API vs browser automation) and filesystem polling in one file. Hard to test, hard to reason about.
**Do this instead:** Split into `github-downloader.js`, `nexus-downloader.js`, and a shared `download-utils.js` for common zip/polling helpers.

### Synchronous File I/O

**What happens:** Nearly all filesystem operations use `fs.readFileSync`, `fs.writeFileSync`, `fs.existsSync`, `fs.readdirSync` throughout the codebase.
**Why it's wrong:** Blocks the event loop unnecessarily. For a CLI tool this is acceptable, but it prevents any future parallel operations (e.g., checking multiple mods concurrently).
**Do this instead:** Use `fs.promises` API for async file I/O, especially in `scanner.js` and `manifest.js` where multiple files are read.

### Module-level `_impl` Registry

**What happens:** `updater.js` uses `const _impl = {}` at module scope, which exported functions check before executing real logic. Tests mutate this object.
**Why it's wrong:** Global mutable state at module level — if tests don't clean up, state leaks between test runs. Not discoverable — new contributors won't know to check `_impl`.
**Do this instead:** Use constructor-based DI or pass dependencies as parameters. Prefer dependency injection or import mocking via test framework.

### Mixed Concerns in cli.js

**What happens:** `scripts/bin/cli.js` (397 lines) contains arg parsing AND substantial logic for `check`, `update`, and `setup-smapi` command handling inline.
**Why it's wrong:** Makes the entry point hard to read and test. Some handlers include direct filesystem checks and output formatting.
**Do this instead:** Each command handler should be a separate module in `scripts/src/commands/` (e.g., `commands/check.js`, `commands/update.js`). `cli.js` should only parse args and dispatch.

## Error Handling

**Strategy:** Mixed — `try/catch` with `console.error` + `process.exit(1)` in CLI layer; promise rejections in pipeline modules; no centralized error handler.

**Patterns:**
- **CLI layer:** `console.error()` messages + `process.exit(1)` for user-facing errors (mods not found, game not found)
- **Pipeline modules:** Functions return `{error: string}` or `null` on failure (e.g., `parseManifest()` returns `{error: 'malformed manifest.json'}`)
- **Async failures:** `checkModUpdates()` returns per-mod `{ update_status: 'error' }` entries rather than throwing
- **OpenCLI:** Errors from `execSync` are caught and re-thrown with human-readable messages
- **No unhandled rejection handler:** Unhandled promise rejections in the pipeline will crash the CLI without cleanup

## Cross-Cutting Concerns

**Logging:** `console.log` / `console.error` only — no logging framework, no log levels, no file logging. Verbose mode (`-v`) prints extra `Path:` fields in scan output.

**Validation:** Minimal — manifest parsing validates required fields (`id`, `name`); CLI validates directory existence; no schema validation for mod objects.

**Caching:** GitHub API responses cached as JSON files in `.stardew-mod-kit/cache/` with 1-hour TTL. Nexus page data is not cached (scraped fresh each time).

**Config:** Single `.env` file loaded via `dotenv` at CLI startup. Two vars: `STARDEW_MOD_KIT_DOWNLOAD_DIR` and `STARDEW_MOD_KIT_DOWNLOAD_TIMEOUT`.

---

*Architecture analysis: 2026-05-17*
