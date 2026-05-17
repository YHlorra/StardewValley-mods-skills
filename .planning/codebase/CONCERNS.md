# Codebase Concerns

**Analysis Date:** 2026-05-17

## Tech Debt

### Browser Automation Dependency (OpenCLI + Chrome)

- **Issue:** Nexus Mods downloads require OpenCLI browser automation tool + Chrome browser with Browser Bridge extension. This is a heavyweight dependency chain not typical for a Node.js CLI tool. Without OpenCLI installed and a Chrome session connected via the extension, Nexus downloads are impossible.
- **Files:**
  - `scripts/src/opencli.js` — Entire Nexus download pipeline depends on OpenCLI commands
  - `scripts/src/nexus.js` — `fetchNexusPage()` calls `openPage()` and `evalInPage()` through OpenCLI
  - `references/nexus-ui-paths.md` — Documents 4 different download paths, all requiring OpenCLI
  - `references/init.md` — Steps 5-6 verify OpenCLI connection and Nexus login
- **Impact:** Complete failure of Nexus-related features if OpenCLI is missing or Chrome is not properly configured. This affects approximately half of all mods (Nexus-sourced). GitHub-sourced mods work without it.
- **Fix approach:** Add explicit pre-flight check that verifies OpenCLI availability before Nexus operations. Consider a future fallback using direct HTTP download if Nexus offers non-browser download alternatives.

### OpenCLI cmd.exe ~600 Character Limit

- **Issue:** `opencli browser eval` commands go through cmd.exe on Windows, which truncates JS code at approximately 600 characters. This causes `SyntaxError: Unexpected end of input` for complex eval scripts. Workaround requires splitting JS into multiple shorter eval calls.
- **Files:**
  - `scripts/src/opencli.js` (lines 22-23): Comment documents the 600-char limit and single-line requirement
  - `references/error-recovery.md`: Documents "JS code truncated" error pattern
- **Impact:** Fragile multi-step eval orchestration. Complex Shadow DOM interactions require splitting into 2-3 eval calls, increasing failure surface.
- **Fix approach:** Add a helper that auto-splits long JS into multiple eval calls, or switch to PowerShell-based invocation that avoids cmd.exe truncation.

### Nexus Web Component Shadow DOM Workaround

- **Issue:** Nexus Mods uses Web Components (`<mod-file-download>`, `<download-modal>`, `<slow-download-prompt>`) whose interactive elements live inside `shadowRoot`. OpenCLI's structured commands (`browser state`/`find`/`click`) operate on `document.querySelectorAll` and cannot penetrate shadow DOM boundaries. Must use `browser eval` with `element.shadowRoot.querySelector()` instead.
- **Files:**
  - `scripts/src/opencli.js` (lines 15-20): Architect's note explaining the Shadow DOM exception
  - `references/nexus-ui-paths.md`: All 4 paths converge at `mod-file-download` shadow `button` for "Slow download"
- **Impact:** The most critical download step ("Slow download") relies on a fragile eval-based workaround. Any change to Nexus Web Component shadow DOM structure breaks downloads.
- **Fix approach:** Wrap Shadow DOM interactions in retry logic with multiple selector fallbacks. Monitor Nexus for CSS framework changes.

### Download-Modal Framework Event Bus

- **Issue:** Nexus `<download-modal>` Web Component uses framework-level event listeners (React/Vue). DOM-level `.click()` and `dispatchEvent(new MouseEvent('click'))` are completely ignored by the component. Steps 1-2 of Path C (download-modal interaction) **cannot be automated** — the user must manually click.
- **Files:**
  - `references/error-recovery.md` (lines 13-15): "No programmatic fix known. Steps 1-2 of Path C must be done manually."
  - `references/nexus-ui-paths.md`: Path C documentation
- **Impact:** Path C (Content Patcher, Stardew Valley Expanded) requires manual user intervention mid-automation, breaking the fully-automated promise.
- **Fix approach:** Investigate if OpenCLI can dispatch synthetic framework events (e.g., `opencli browser click` with coordinate-based clicking). Alternatively, detect Path C early and use an alternative navigation strategy.

### .env.example Has Typo in Default Path

- **Issue:** The `.env.example` file contains the default value `STARDEW_MOD_KIT_DOWNLOAD_DIR=E:/Downland` — "Downland" is a typo of "Download". This will confuse users who copy it directly.
- **Files:**
  - `scripts/.env.example` (line 3): `STARDEW_MOD_KIT_DOWNLOAD_DIR=E:/Downland`
- **Impact:** Confusion for first-time users. The directory won't exist, causing download failures.
- **Fix approach:** Correct to `E:/Downloads` and add a comment noting this should match the user's actual Chrome download path.

## Known Bugs

### Git Commit Message Quoting on Windows

- **Symptoms:** The `gitCommit()` function in `updater.js` wraps the commit message in double quotes manually: `git commit -m "message"`. If the mod name contains special characters (spaces, quotes, parentheses), the shell may interpret them incorrectly.
- **Files:**
  - `scripts/src/updater.js` (line 69): `execSync('git ' + args.join(' '), ...)` with manual quoting
- **Trigger:** Updating a mod whose name contains characters requiring shell escaping.
- **Workaround:** The commit message format is `"Update {ModName} v{old} → v{new}"` — most mod names are safe. But a mod named e.g. `Karmy's "Best" Mod` would break.
- **Fix approach:** Use `spawn` with args array (avoid shell interpretation) instead of `execSync` with concatenated string.

### Zip Folder Name Mismatch During Extraction

- **Symptoms:** `replaceMod` fails with "no matching folder found in zip" because the zip's internal folder structure doesn't match the local mod folder name. Example: SVE zip has `Stardew Valley Expanded Code/` but local folder is `StardewValleyExpanded/`.
- **Files:**
  - `references/error-recovery.md` (lines 38-42): Documents the mismatch pattern
  - `scripts/src/downLoader.js` (approximate): Extraction logic
- **Trigger:** Updating a mod whose zip packaging uses a different folder name convention than the installed folder.
- **Workaround:** Manual extraction and content-type matching (code → code, `[CP]` → `[CP]`, `[FTM]` → `[FTM]`).
- **Fix approach:** Implement fuzzy folder name matching (strip spaces, normalize case, remove version suffixes) before falling back to content-type matching.

### Scanner Skipping Nested Mod Structures

- **Symptoms:** The scanner checks one level of nesting for sub-mod manifests (e.g., SVE's collection structure). Deeper nesting or non-standard layouts are silently skipped.
- **Files:**
  - `scripts/src/scanner.js` (lines 42-71): Only checks one level of nesting (`item/sub/manifest.json`)
- **Trigger:** Mods with 3+ levels of nesting or unconventional directory layouts.
- **Fix approach:** Implement recursive manifest discovery instead of single-level nesting.

## Security Considerations

### GitHub API Token Exposure Risk

- **Risk:** The `github.js` module uses GitHub Releases API without authentication. This is rate-limited to 60 requests/hour for unauthenticated users. If the user has many mods, batch checks may hit the limit mid-operation.
- **Files:**
  - `scripts/src/github.js` (lines 72-77): `fetch()` call to GitHub API with no auth header
  - `scripts/src/smapi.js` (lines 72-77): Same pattern for SMAPI release fetch
- **Current mitigation:** 1-hour cache TTL (`github.js` line 14: `CACHE_TTL_MS = 60 * 60 * 1000`). Cache stored in `.stardew-mod-kit/cache/`.
- **Recommendations:** Support optional `GITHUB_TOKEN` environment variable for authenticated requests (5000 req/hr limit). Retry with backoff on 403 rate-limit responses.

### Script Execution via execSync

- **Risk:** The codebase extensively uses `child_process.execSync()` with user-influenced strings. While current usage constructs safe commands, the pattern is risky for future extension.
- **Files:**
  - `scripts/src/opencli.js` (line 42): `` `opencli browser eval "${js}"` `` — JS code passed through shell
  - `scripts/src/opencli.js` (line 48): `` 'opencli ' + args.join(' ') `` — args joined and passed to shell
  - `scripts/src/smapi.js` (line 25): `` `powershell -Command "(Get-Item '${dllPath}')..."` `` — file path interpolated
  - `scripts/src/updater.js` (line 20): `` 'git ' + args.join(' ') `` — git command constructed from args
- **Current mitigation:** Most arguments come from mod manifest files, not user input directly. The `opencli.js` eval JS code is hard-coded in source, not user-supplied.
- **Recommendations:** Audit all `execSync` calls for command injection vectors. Prefer `spawn` with args array over `execSync` with string concatenation as a defense-in-depth measure, especially in `updater.js` and `opencli.js`.

### Environment Variable for Download Directory

- **Risk:** The download directory path is passed via `.env` (`STARDEW_MOD_KIT_DOWNLOAD_DIR`). If unset, fallback behavior is unclear. The `.env` file is gitignored but could contain sensitive path information.
- **Files:**
  - `scripts/.env.example` — Template for env configuration
  - `scripts/.gitignore` — `.env` listed
  - `scripts/src/downLoader.js` (implied) — Uses env var for download path
- **Current mitigation:** `.env` is gitignored. `.env.example` provides template.
- **Recommendations:** Add a clear error message when `STARDEW_MOD_KIT_DOWNLOAD_DIR` is unset, showing the expected path. Validate the directory exists before download attempts.

## Performance Bottlenecks

### Sequential Mod Update Processing

- **Problem:** The `checkModUpdates()` function in `checker.js` iterates over mods sequentially (`for...of` loop) with `await` on each GitHub API call. Each Nexus page check also requires sequential OpenCLI browser navigation.
- **Files:**
  - `scripts/src/checker.js` (line 40): `for (const mod of mods) { ... await fetchLatestRelease(...) }`
- **Cause:** Each mod's remote check requires a network call (GitHub API) or browser interaction (Nexus OpenCLI). With 20+ mods, this can take 30-60 seconds.
- **Improvement path:** Introduce concurrent fetching with throttling. GitHub API calls can be parallelized (rate limit: 60/hr unauthenticated). Nexus checks are inherently serial (shared browser session).

### No Bundled Runtime

- **Problem:** The CLI requires `node_modules/` to be installed via `npm install` before running. No bundling or packaging strategy exists. First-time setup requires network access and npm registry availability.
- **Files:**
  - `scripts/package.json` — Dependencies: `dotenv@^17.4.2`, `semver@^7.7.4`
  - `scripts/package-lock.json` — Lockfile present
- **Improvement path:** Consider bundling with `esbuild` or `pkg` for a standalone executable. This would eliminate the npm install step and reduce startup time.

## Fragile Areas

### Nexus UI Path Detection (4 Paths)

- **Files:**
  - `references/nexus-ui-paths.md` — Complete documentation of all 4 paths
  - `scripts/src/opencli.js` — Shadow DOM workarounds
  - `scripts/src/scraper.js` — Version text extraction with fragile regex patterns
- **Why fragile:** Nexus Mods undergoes periodic UI redesigns. The 4-path decision tree relies on CSS selectors (`#action-manual`, `.mfp-content`, `mod-file-download`, `download-modal`) that can change without notice. The Shadow DOM penetration via `element.shadowRoot.querySelector()` is particularly brittle — Nexus could restructure Web Component internals at any time.
- **Safe modification:** Add new path selectors as constants at the top of the path detection function. Never remove existing paths until confirmed obsolete by testing against real Nexus pages.
- **Test coverage:** No automated tests. Path detection must be verified manually against live Nexus pages.

### Manifest Parsing (sanitizeJson Pipeline)

- **Files:**
  - `scripts/src/manifest.js` — `sanitizeJson()` with 5-step regex pipeline
  - `references/manifest-parsing.md` — Documents each regex step and real-world examples
- **Why fragile:** The regex-based JSON sanitization makes assumptions about comment placement (`//` only at line start), trailing comma patterns, and encoding (UTF-8 BOM). A manifest that violates these assumptions (e.g., `/*` inside a string value, `//` mid-line) will fail to parse.
- **Safe modification:** Each regex step is tested against known real-world manifests. When adding a new sanitization step, verify it doesn't break the existing examples in `references/manifest-parsing.md`. Consider using a JSON5 parser library as a more robust alternative.
- **Test coverage:** Two test scripts in `package.json` scripts section: `node test/fixtures/mods/Mod1/manifest.test.js && node test/fixtures/mods/Mod3_malformed/manifest.test.js`.

### Git Repository Dependency for Rollback

- **Files:**
  - `scripts/src/rollback.js` — `listModHistory()` and `promptRollback()`
  - `scripts/src/updater.js` — `gitCommit()` and `isGitRepo()`
- **Why fragile:** All `update` and `rollback` operations assume the Mods directory is a git repository with commit history. `listModHistory()` filters commits by mod name string match (`line.includes(modName)`), which can match unrelated commits if mod names share substrings.
- **Safe modification:** Always run `isGitRepo()` before git operations. For history filtering, prefer more precise matching (e.g., check commit message format `Update {name} v...`).
- **Test coverage:** No automated tests for git operations.

### Version Text Scraping via Regex

- **Files:**
  - `scripts/src/scraper.js` — `extractVersionFromText()` and `extractDownloadUrl()`
  - `scripts/src/nexus.js` — Calls scraper on `document.body.innerText`
- **Why fragile:** Version extraction relies on Nexus rendering version info in a specific text layout (`"Version\nX.Y.Z"`). If Nexus changes how version info is rendered (e.g., SVG badges, data attributes instead of visible text), the regex fails silently returning `null`.
- **Safe modification:** Add fallback selectors for version extraction (e.g., JSON-LD structured data, meta tags, or API calls). Always verify extracted version is non-null before proceeding with update comparison.
- **Test coverage:** None.

### Detector Relies on Windows Registry

- **Files:**
  - `scripts/src/detector.js` — `getSteamPathFromRegistry()` queries Windows registry
  - `scripts/src/detector.js` — `parseLibraryFolders()` reads Steam VDF config
- **Why fragile:** Game path detection is entirely Windows-centric. On Linux/macOS (where SMAPI and Stardew Valley also run), `detectGamePath()` returns `null` and the user must always specify `--path`. The VDF parser (`parseLibraryFolders`) uses a simple regex that may break with VDF format changes.
- **Safe modification:** Add platform-appropriate detection (macOS: `~/Library/Application Support/Steam/`, Linux: `~/.steam/`). Use the `--path` fallback as a primary path, not a last resort.
- **Test coverage:** None.

## Scaling Limits

### GitHub API Rate Limit (Unauthenticated)

- **Current capacity:** 60 requests/hour
- **Limit:** Each `check` call triggers one API request per GitHub-sourced mod. With 30 GitHub mods and a fresh cache, a single check hits 50% of the hourly budget.
- **Scaling path:** Support `GITHUB_TOKEN` env var (5000 req/hr). Increase cache TTL beyond 1 hour. Batch-check with `If-None-Match` ETag headers.

### OpenCLI Single Browser Session

- **Current capacity:** One browser session, one tab at a time
- **Limit:** Nexus downloads are serialized — each mod must complete its full download pipeline before the next starts. For a batch update of 10 Nexus mods, this can take 5-10 minutes.
- **Scaling path:** Explore OpenCLI multi-tab or tab-switching capabilities. Or redesign to allow background downloads via direct URL fetching (if Nexus supports it).

## Dependencies at Risk

### OpenCLI (Browser Automation)

- **Risk:** OpenCLI is a less-maintained open-source tool. If it stops being maintained or breaks with Chrome updates, the entire Nexus download pipeline fails.
- **Impact:** All Nexus mod operations (updates, fresh installs) become impossible. Only GitHub-sourced mods remain functional.
- **Migration plan:** If OpenCLI becomes unavailable, alternatives include:
  1. Direct Playwright/Puppeteer integration (heavier dependency)
  2. Reverse-engineer Nexus download API for direct HTTP downloads
  3. Guide user to manual download workflow

### PowerShell (Windows-Specific)

- **Risk:** SMAPI version detection (`smapi.js` line 25), zip extraction (referenced in `error-recovery.md`), and other operations rely on PowerShell. On non-Windows platforms or systems without PowerShell (increasingly common), these commands fail.
- **Impact:** SMAPI version detection becomes unavailable. Zip extraction falls back to manual procedures.
- **Migration plan:** Add Node.js-native alternatives for PowerShell operations:
  1. Use `child_process.execFile` with platform-appropriate commands
  2. Use `adm-zip` npm package for cross-platform zip handling
  3. Detect PowerShell availability at init and log warning if missing

### Chrome Browser

- **Risk:** OpenCLI relies on Chrome with the Browser Bridge extension. Chrome updates can break the extension. Chrome must be configured to auto-download files ("Ask where to save" must be disabled).
- **Impact:** Complete Nexus download failure if Chrome settings aren't correct or the extension breaks.
- **Migration plan:** Add init-time verification that Chrome settings are correct. Document the "Ask where to save" requirement prominently.

## Missing Critical Features

### No Update Dry-Run Mode

- **Problem:** The `update` command immediately downloads and replaces mod files. There is no `--dry-run` flag to preview what would be downloaded and changed without making modifications.
- **Blocks:** Users cannot safely preview update impact before committing changes. Risk of unwanted updates.
- **Priority:** Medium — important for user confidence but not blocking core functionality.

### No Cache Invalidation UI

- **Problem:** GitHub API responses are cached for 1 hour. There is no CLI flag to force cache refresh (`--no-cache` or `--refresh`).
- **Blocks:** Users who want immediate update checks after a mod author releases a new version must wait up to 1 hour or delete the `.stardew-mod-kit/cache/` directory manually.
- **Priority:** Low — workaround exists (delete cache dir).

### No Per-Mod Update Exclusion

- **Problem:** The update pipeline processes all outdated mods. There is no way to exclude specific mods from batch updates.
- **Blocks:** Users cannot skip specific mods they want to keep at current versions.
- **Priority:** Low — user can update one mod at a time by name.

## Test Coverage Gaps

### Entire Nexus Download Pipeline Untested

- **What's not tested:** All OpenCLI browser interactions, Nexus path detection, Shadow DOM traversal, download trigger, zip extraction.
- **Files:**
  - `scripts/src/opencli.js` (all)
  - `scripts/src/nexus.js` (all)
  - `scripts/src/scraper.js` (all)
  - `scripts/src/downLoader.js` (Nexus-related portions)
- **Risk:** Any Nexus UI change silently breaks downloads until a user reports the failure. No regression detection.
- **Priority:** High

### Git Operations Untested

- **What's not tested:** Git repository detection, commit creation, rollback history listing, rollback execution.
- **Files:**
  - `scripts/src/updater.js` (git-related functions)
  - `scripts/src/rollback.js` (all)
- **Risk:** Git operations modify versioned game data. Bugs could corrupt mod history or fail to rollback properly.
- **Priority:** High

### Game Path Detection Untested

- **What's not tested:** Steam registry queries, VDF parsing, library folder discovery, cross-platform path detection.
- **Files:**
  - `scripts/src/detector.js` (all)
- **Risk:** Path detection is the very first step. A failure here blocks all subsequent operations and forces manual `--path` usage.
- **Priority:** Medium

### Scanner Edge Cases Untested

- **What's not tested:** Nested sub-mods beyond 1 level, malformed manifests with unusual comment patterns, BOM handling, very large mod collections.
- **Files:**
  - `scripts/src/scanner.js` (all)
  - `scripts/src/manifest.js` (edge cases)
- **Priority:** Medium

### SMAPI Management Untested

- **What's not tested:** Version detection, download, Steam launch option configuration.
- **Files:**
  - `scripts/src/smapi.js` (all)
- **Priority:** Medium

---

*Concerns audit: 2026-05-17*
