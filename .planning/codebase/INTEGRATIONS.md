# External Integrations

**Analysis Date:** 2026-05-17

## APIs & External Services

**Nexus Mods** — Primary mod distribution platform for Stardew Valley.
- Mod page URL format: `https://www.nexusmods.com/stardewvalley/mods/{modId}`
- Source detection pattern: `Nexus:\d+` in SMAPI manifest.json `UpdateKeys` array
- Browser automation via OpenCLI (no official API key needed)
- Implementation: `scripts/src/nexus.js`, `scripts/src/scraper.js`
- Version scraping: Looks for `Version\nX.Y.Z` pattern in page text content
- Download driver: `scripts/src/downloader.js` with file-system polling for completed browser downloads

**GitHub API** — For GitHub-hosted mod releases (e.g., SMAPI, content packs).
- Endpoint: `https://api.github.com/repos/{owner}/{repo}/releases/latest`
- Auth: Unauthenticated (public repos only; subject to 60 req/h rate limit)
- User-Agent: `stardew-mod-kit`
- Accept header: `application/vnd.github+json`
- Source detection patterns (priority order): `github:owner/repo` → full GitHub URL → `owner/repo` fallback
- Implementation: `scripts/src/github.js`
- Caching: Disk cache at `.stardew-mod-kit/cache/github-{owner}-{repo}.json` with 1-hour TTL
- Custom error class: `RateLimitError` with `retryAfter` field for 403 handling

## Data Storage

**Local Filesystem Only — No External Database**

**Game Path Detection:**
- Windows registry: `HKCU:\Software\Valve\Steam` → `SteamPath` via PowerShell (`scripts/src/detector.js`)
- Steam library parsing: Parses `libraryfolders.vdf` for multi-library Steam installations
- SMAPI console log parsing: Fastest init path — extracts `Mods go here: <path>` from user-provided log
- Fallback: User-specified `--path` argument

**Local Cache:**
- Path: `.stardew-mod-kit/cache/` (gitignored via `scripts/.gitignore`)
- Contains: GitHub API responses (JSON with `data` + `cached_at` timestamp)
- TTL: 60 minutes
- Failure mode: Cache write failures are silently ignored; stale cache is discarded

## Mod Repository Integration

**Nexus Mods — 4 UI Path Patterns**

Nexus Mods uses a mix of old and new UI. The system handles 4 distinct download entry paths, all converging on the same final step. Decision logic is documented in `references/nexus-ui-paths.md`.

| Path | Signature | Automation Level |
|------|-----------|-----------------|
| **Path A** (Old UI Popup) | Click "Manual" → Magnific Popup `.mfp-content` → Download link | Fully automated |
| **Path B** (Direct Jump) | Click "Manual" → Instant redirect to `?tab=files&file_id=XXX` | Fully automated |
| **Path C** (download-modal) | `<download-modal>` Web Component detected on page — requires shadow DOM traversal | Partially automated (eval for shadow DOM) |
| **Path D** (Files Tab) | Click "Manual" → lands on `?tab=files` (file listing, no direct file_id) | Fully automated |

All paths converge on clicking "Slow download" button inside `<mod-file-download>` shadow DOM.

**Complexity decisions:**
- Structured OpenCLI commands (`browser click`, `browser wait selector`) are preferred for light DOM
- `browser eval` is used ONLY for shadow DOM traversal (Nexus Web Components `<mod-file-download>`, `<download-modal>`, `<slow-download-prompt>`) — the one exception documented in `opencli.js`
- `browser wait time` (hard sleep) used as last resort for SPA transitions and shadow DOM renders

**GitHub Mods — Direct API** `scripts/src/github.js`
- Fully automated via Node.js built-in `fetch`
- No browser automation needed
- Asset download: Finds `.zip` or `.tar.gz` asset using `release.assets.find()`, falls back to `release.zipball_url`
- Download flow: `fetch(url)` → `response.arrayBuffer()` → `Buffer.from(data)` → temp file at `os.tmpdir()`

## SMAPI Integration

**SMAPI (Stardew Valley Mod Loader)** — `scripts/src/smapi.js`

**Detection:**
- Checks for `StardewModdingAPI.dll` or `StardewModdingAPI.exe` in game root directory
- Extracts `ProductVersion` via PowerShell `(Get-Item ...).VersionInfo.ProductVersion`
- Fallback: WMI query `wmic datafile where name=... get Version`

**GitHub Release Fetching:**
- Repo: `Pathoschild/SMAPI`
- Endpoint: `https://api.github.com/repos/Pathoschild/SMAPI/releases/latest`
- Same cache mechanism as `scripts/src/github.js` (shared `.stardew-mod-kit/cache/` directory)
- Asset selection: Windows installer (`.exe`) on Windows, cross-platform `.zip` on other OS

**Installation Pipeline:**
1. Download SMAPI release from GitHub
2. Run installer with correct game path argument
3. Verify installation by re-checking `ProductVersion`
4. Configure Steam launch options (`--mods-path` flag)

**Update/Check:**
- Compares local `ProductVersion` against latest release `tag_name`
- Supports `--check` (status only), `--force` (reinstall), `--json` (machine-readable)

## File System

**Mod Directory Scanning** — `scripts/src/scanner.js`
- Recursive two-level scan for `manifest.json` files
- Supports nested mod collections: SVE (Stardew Valley Expanded) has subdirectories each with their own `manifest.json`
- Skips directories without `manifest.json` with reason tracking

**Archive Handling** — `scripts/src/downloader.js`
- GitHub: `fetch` → `arrayBuffer` → `Buffer` → temp file
- Nexus: Browser initiates download → poll download directory for new `.zip` files sorted by mtime
- Extract: `scripts/src/updater.js` handles zip extraction and file replacement

**Manifest Parsing** — `scripts/src/manifest.js`
- SMAPI manifest.json supports "JSON with comments" (JS-style `//` and `/* */`)
- `sanitizeJson()` removes BOM, normalizes CRLF, strips comments, removes trailing commas
- Supports both camelCase fields (tool's own format) and PascalCase (SMAPI standard): `UniqueID`, `Name`, `Version`, `UpdateKeys`

## Git Integration

**Version control for Mods directory:**

| Operation | File | Method |
|-----------|------|--------|
| Initialize repo | `updater.js` | `git status` + `git init` if not a repo |
| Commit update | `updater.js` | `git add . && git commit -m "Update <ModName> v<old> → v<new>"` |
| View history | `rollback.js` | `git log --oneline` filtered by mod name |
| Rollback | `rollback.js` | `git checkout <hash> -- <mod-path>` |
| Interactive selection | `rollback.js` | `readline` prompt with numbered commit list |

Commit message format: `Update <ModName> v<old> → v<new>` for updates, `Rollback <ModName> to <commit-hash>` for rollbacks.

## Environment Configuration

**Required env vars:**
- `STARDEW_MOD_KIT_DOWNLOAD_DIR` — Directory where browser downloads land (for Nexus mod polling). Default if unset: not specified.

**Optional configuration:**
- No API keys required for Nexus (browser automation uses authenticated Chrome session)
- No GitHub token required (unauthenticated, rate-limited to 60 requests/hour)

**Secrets location:**
- `scripts/.env` — Download directory path only (gitignored)
- All credentials/authentication handled through the user's Chrome session (Nexus login cookies persist in browser)

## Webhooks & Callbacks

**Incoming:** None

**Outgoing:** None

## External Tool Prerequisites

**Runtime dependencies installed separately:**
| Tool | Purpose | Installation guidance |
|------|---------|----------------------|
| OpenCLI | Nexus Mods browser automation | User-installed CLI tool, verified during init step 5 |
| Chrome + Browser Bridge | OpenCLI browser target | Chrome extension required, verified during init |
| Git | Version control for mods | Verified during init step 7 |
| Node.js v18+ | Runtime | Verified during init step 4 |
| npm | Package management | Used for `npm install` of `dotenv` + `semver` |

---

*Integration audit: 2026-05-17*
