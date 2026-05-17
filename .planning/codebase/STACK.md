# Technology Stack

**Analysis Date:** 2026-05-17

## Languages

**Primary:**
- JavaScript (ES2020+) — All CLI source code and modules. No TypeScript or transpilation step.

**Secondary:**
- PowerShell — Used for Windows-specific operations: SMAPI version detection via `Get-Item`, Steam registry path querying, WMI fallback for DLL version extraction.

## Runtime

**Environment:**
- Node.js v18+ — Required for native `fetch` support (used by the GitHub API client at `scripts/src/github.js` and the downloader at `scripts/src/downloader.js`). `execSync` and `spawn` are used for child process management (git, OpenCLI, PowerShell).

**Package Manager:**
- npm
- Lockfile: `scripts/package-lock.json` present

## CLI Application

**Package Name:** `stardew-mod-kit` v0.1.0

**Entry Point:**
- `scripts/bin/cli.js` — shebang'd CLI with subcommands: `scan`, `check`, `update`, `rollback`, `setup-smapi`

**Source Modules** (`scripts/src/`):
| Module | Purpose |
|--------|---------|
| `scanner.js` | Recursive directory scanning, SMAPI manifest.json discovery, nested mod support (SVE-style) |
| `manifest.js` | JSON parser with sanitization (BOM stripping, single/multi-line comment removal, trailing comma removal) |
| `detector.js` | Steam path discovery via Windows registry + libraryfolders.vdf parsing |
| `nexus.js` | Nexus Mods source detection (`Nexus:\d+` pattern) + page fetching via OpenCLI |
| `github.js` | GitHub source detection (3-priority patterns) + release fetching + disk cache with 1h TTL |
| `checker.js` | Version comparison with `semver`, routing to Nexus/GitHub source, results aggregation |
| `scraper.js` | Page text scraping for Nexus version numbers and download URLs |
| `downloader.js` | GitHub asset download via `fetch`; zip polling for browser-downloaded Nexus files |
| `opencli.js` | Shared OpenCLI interface — structured browser commands + eval-based shadow DOM operations |
| `updater.js` | Git commit pipeline (`git add . && git commit`), zip extraction, file replacement |
| `rollback.js` | Git history listing, interactive commit selection, `git checkout` rollback |
| `output.js` | Table/JSON formatter for scan results |
| `output-check.js` | Table/JSON formatter for check results |

**Subcommands:**
- `scan [--path] [--json]` — Discover mods and print table or JSON
- `check [--path] [--json]` — Scan + compare versions against Nexus/GitHub remotes
- `update <mod-name> [--path]` — Full pipeline: check → download → extract → replace → git commit
- `rollback <mod-name> [--path]` — List git history → select commit → restore → commit rollback
- `setup-smapi [--path] [--check] [--force] [--json]` — Install/check/update SMAPI

## External Dependencies (npm)

**Critical:**
- `dotenv` ^17.4.2 — Loads `.env` configuration (download directory path) at CLI startup
- `semver` ^7.7.4 — Semantic version parsing and comparison for mod version diffing

**No production dependencies for:**
- Browser automation — Delegated to external `opencli` CLI tool (not an npm package)
- HTTP fetching — Uses Node.js built-in `fetch` (v18+)
- Archive extraction — Uses Node.js built-in `child_process` + system `tar`/unzip

## External Tool Dependencies

**OpenCLI:**
- Purpose: Browser automation for Nexus Mods (execute Structured browser commands + eval JavaScript in-page)
- Invocation: `opencli browser click|open|wait|eval|get` via `child_process.execSync`
- Requirements: Chrome with Browser Bridge extension installed and connected

**Git:**
- Purpose: Version control for Mods directory, update commit tracking, rollback
- Invocation: `git add`, `git commit`, `git log`, `git checkout` via `child_process.execSync`/`spawn`
- Initializes repo in Mods directory if absent (`git init`)

**PowerShell:**
- Purpose: Windows registry queries, SMAPI DLL version extraction
- Invocation: `powershell -Command "..."` via `child_process.execSync`

## Configuration

**Environment:**
- File: `scripts/.env` (gitignored)
- Template: `scripts/.env.example` — single variable: `STARDEW_MOD_KIT_DOWNLOAD_DIR=E:/Downland`
- Loaded by: `require('dotenv').config()` at `scripts/bin/cli.js:3`

**Runtime state:**
- Cache directory: `.stardew-mod-kit/cache/` — GitHub API responses with 1-hour TTL (gitignored)

## Platform Requirements

**Development:**
- Node.js v18+
- npm
- Git
- OpenCLI + Chrome with Browser Bridge extension
- Windows (for SMAPI/Steam registry features — partial functionality on macOS/Linux)
- PowerShell (Windows-only feature for registry queries)
- Stardew Valley installed via Steam (for path auto-detection)

**Production:**
- Same as development. The CLI runs locally on the user's machine.

## Test Infrastructure

**Test framework:** None — test runs via direct Node.js execution
- Test command: `npm test` → runs `node test/fixtures/mods/Mod1/manifest.test.js && node test/fixtures/mods/Mod3_malformed/manifest.test.js`
- Test fixtures: `test/fixtures/mods/` with sample manifest.json files (valid, malformed)
- No test runner (Jest, Mocha, etc.) is installed
- Private testability registry: `updater.js` uses `_impl` object pattern for monkey-patching git commands in tests

---

*Stack analysis: 2026-05-17*
