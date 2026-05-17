<!-- refreshed: 2026-05-17 -->
# Coding Conventions

**Analysis Date:** 2026-05-17

**Focus:** Code conventions and patterns

## Language & Runtime

**Language:** Plain JavaScript (ES6+). No TypeScript anywhere in the codebase.

**Runtime:** Node.js v18+

**Package Manager:** npm
- Lockfile: `package-lock.json` (committed)
- Dependencies: `dotenv` ^17.4.2, `semver` ^7.7.4

## Module Format

**Strict CommonJS** — no ES modules (`import`/`export`) used.

```javascript
// Requiring
const fs = require('fs');
const path = require('path');
const { parseManifest } = require('./manifest');

// Exporting
module.exports = { scanMods };
module.exports = { detectGitHubSource, fetchLatestRelease, RateLimitError };
```

**Pattern:** Always destructure named exports from local modules. Use full namespace for Node built-ins (`fs`, `path`, `os`).

## Naming Patterns

**Files:**
- All lowercase with hyphens: `scanner.js`, `output-check.js`, `setup-smapi`, `error-recovery.md`
- Source in `scripts/src/<name>.js`, CLI entry point at `scripts/bin/cli.js`

**Functions:**
- `camelCase` — descriptive verbs: `scanMods()`, `checkModUpdates()`, `detectGitHubSource()`, `formatCheckTable()`, `parseLibraryFolders()`
- Async functions prefixed semantically: `fetchLatestRelease()`, `downloadNexusMod()`, `waitForDownloadComplete()`

**Variables:**
- `camelCase` for all identifiers
- Constants in `UPPER_SNAKE_CASE` for module-level primitives: `GITHUB_PATTERNS`, `NEXUS_PATTERN`, `CACHE_DIR`, `CACHE_TTL_MS`

**Types (pseudo-types in JSDoc):**
- `camelCase` for object shape names: `CheckResult`, `RateLimitError`
- `PascalCase` only for custom Error classes: `RateLimitError`

## Code Style

**Formatting:** No external formatter configured. Manual formatting observed:
- 2-space indentation
- Single quotes for strings (`require('fs')` not `require("fs")`)
- Semicolons required
- Opening braces on same line (K&R style)

**Empty catch blocks:** Used intentionally for silent fallbacks:
```javascript
} catch (e) { /* ignore readdir errors */ }
} catch (_) {}          // intentional no-op
} catch (e) { /* parse failed, use steamPath only */ }
```

## Import Organization

1. **Node.js built-ins first** (`fs`, `path`, `os`, `child_process`)
2. **Third-party packages** (`semver`, `dotenv`)
3. **Local modules** (`./manifest`, `./github`, `./nexus`)
4. **Dynamic requires** happen inside functions (not at top level) for CLI commands in `cli.js`

## Error Handling

**Pattern:** try/catch with early return of `null` or error-shaped object, only `throw` for fatal/unrecoverable errors.

**Style A — Return null on error** (preferred for fetching/external calls):
```javascript
// scripts/src/github.js
try {
  response = await fetch(url, { ... });
} catch (e) {
  return null;  // Network error — silently degrade
}
```

**Style B — Return error object** (parsing failures):
```javascript
// scripts/src/manifest.js
function parseManifest(manifestPath) {
  try {
    const data = readJsonFile(manifestPath);
    if (!id || !name) {
      return { error: 'manifest.json missing required fields (id, name)' };
    }
    return { id, name, version, ... };
  } catch (e) {
    return { error: 'malformed manifest.json' };
  }
}
```

**Style C — Throw Error** (fatal/invariant violations):
```javascript
// scripts/src/updater.js
throw new Error(`git add failed: ${addResult.stderr}`);
throw new Error(`git commit failed: ${commitResult.stderr}`);

// scripts/src/downloader.js
throw new Error('No download button found on mod page (tried old and new UI).');
throw new Error('Slow download button not found.');
```

**Custom error class:**
```javascript
// scripts/src/github.js
class RateLimitError extends Error {
  constructor(retryAfter) {
    super('GitHub API rate limit exceeded');
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}
```

**Top-level CLI error handling** — always `console.error` + `process.exit(1)`:
```javascript
// scripts/bin/cli.js
console.error('Stardew Valley not found. Use --path to specify mods directory.');
process.exit(1);
```

## CLI Flag Conventions

All commands in `scripts/bin/cli.js` follow unified flag conventions:

| Flag | Type | Purpose |
|------|------|---------|
| `--path <dir>` | String | Override mods directory path |
| `--json` | Boolean | Switch output to JSON mode |
| `--force` | Boolean | Skip safety checks (SMAPI setup) |
| `--check` | Boolean | Validate only, no changes (SMAPI) |
| `--verbose`, `-v` | Boolean | Show detailed output (scan) |

**Flag parsing pattern** — manual loop over `process.argv` (no arg library):
```javascript
for (let i = 0; i < parsedArgs.length; i++) {
  if (parsedArgs[i] === '--path' && parsedArgs[i + 1]) {
    modsPath = path.resolve(parsedArgs[++i]);
  } else if (parsedArgs[i] === '--json') {
    outputJson = true;
  } else if (parsedArgs[i] === '-v' || parsedArgs[i] === '--verbose') {
    verbose = true;
  }
}
```

## Output Conventions

**Default:** Human-readable table format with aligned columns:
```javascript
// scripts/src/output.js
const nameWidth = Math.min(Math.max(...mods.map(m => m.name.length), 20), 40);
const header = ['Name'.padEnd(nameWidth), 'Version'.padEnd(versionWidth), 'Source'].join('  ');
```

**JSON mode:** Full structured output via `--json` flag, always with `checked_at`/`scanned_at` timestamps and summary counts.

**Output module separation:** Each command has its own output module:
- `scripts/src/output.js` — scan command output
- `scripts/src/output-check.js` — check command output

## JSDoc Conventions

Every exported function has a JSDoc block with `@param` and `@returns`:

```javascript
/**
 * Compare local version against remote version.
 * @param {string} localVersion
 * @param {string} remoteVersion
 * @returns {'up-to-date' | 'update-available' | 'newer'}
 */
function compareVersions(localVersion, remoteVersion) { ... }
```

Optional fields indicated with `| null`:
```javascript
/**
 * Detect GitHub source from update_keys array.
 * @param {string[]} updateKeys - Array of update keys from manifest.json
 * @returns {{owner: string, repo: string, sourceKey: string} | null}
 */
```

## Function Design

**Size:** Functions are kept focused — typically 20-60 lines. Larger modules split concerns across multiple files (14 source files, each with one primary responsibility).

**Parameters:** Named objects preferred over positional when 3+ params. Default parameter values used sparingly.

**Return Values:** Functions consistently return either `null` (not found/error) or a well-shaped result object. Never `undefined`.

## Module Design

**Single Responsibility:** Each file owns one concern:
- `scanner.js` — filesystem scanning only
- `checker.js` — version comparison logic
- `manifest.js` — JSON manifest parsing
- `github.js` — GitHub API interaction + caching
- `nexus.js` — Nexus Mods page interaction
- `downloader.js` — file download + extraction
- `output.js` / `output-check.js` — display formatting
- `rollback.js` — git rollback operations
- `opencli.js` — OpenCLI browser automation adapter
- `smapi.js` — SMAPI install/update logic
- `detector.js` — game path discovery (registry)

**No barrel files.** Each module is required directly from its file path.

## Section Comments

Section dividers use comment borders with em-dashes:
```javascript
// ── Version detection ────────────────────────────────────────────

// ── Structured browser commands (light DOM) ──────────────────────

// ── Filesystem helpers (local polling, not OpenCLI) ──────────────
```

## Configuration

**Environment variables** loaded via `dotenv` at CLI entry point:
```javascript
// scripts/bin/cli.js
require('dotenv').config();
```

**Env config file:** `scripts/.env.example` documents required variable:
```
STARDEW_MOD_KIT_DOWNLOAD_DIR=E:/Downland
```

**Git-ignored:** `.env` in both root `.gitignore` and `scripts/.gitignore`.

**File-based caching** in `.stardew-mod-kit/cache/` with 1-hour TTL:
```javascript
const CACHE_DIR = '.stardew-mod-kit/cache';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
```

## Git Conventions

**Commit message format:**
```
Update <ModName> v<old> → v<new>
Install <ModName> v<version>
```

**Rollback mechanism** uses `git log --oneline` filtered by mod name, then `git checkout` for the specific path:
- `scripts/src/rollback.js` — `listModHistory()` greps git log by mod name
- Git operations use `spawn('git', args, { shell: true, cwd })`
- Fallback to `execSync` in `updater.js`

## Testability Convention

**`_impl` registry pattern** for monkey-patching in tests:
```javascript
// scripts/src/updater.js
const _impl = {};

async function isGitRepo(dir) {
  return _impl.isGitRepo ? _impl.isGitRepo(dir) : _isGitRepo(dir);
}
_impl.isGitRepo = null; // allow override
```

This allows test code to intercept `isGitRepo()`, `gitCommit()`, `replaceMod()` etc. without mocking at the module system level.

## OpenCLI Eval Rules

When passing JavaScript to `opencli browser eval`:
- Code must be collapsed to a single line (cmd.exe limitation)
- Must NOT use `//` comments (they'd eat the rest of the single-line code)
- Use single quotes for strings (avoid cmd.exe double-quote escaping)

```javascript
// scripts/src/opencli.js
const js = args[2].replace(/\r?\n/g, ' ').replace(/ +/g, ' ');
```

---

*Convention analysis: 2026-05-17*
