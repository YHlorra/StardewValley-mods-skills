<!-- refreshed: 2026-05-17 -->
# Testing Patterns

**Analysis Date:** 2026-05-17

**Focus:** Testing approach and verification patterns

## Test Framework

**Runner:** No test runner framework installed. Testing is done through:
- Node.js script execution via package.json scripts
- Manual CLI command verification
- `_impl` monkey-patching for isolated function testing

**Config:** No test configuration files (`jest.config.*`, `vitest.config.*`) present.

**Run Commands:**
```bash
npm test                           # Runs manual manifest test scripts
node bin/cli.js scan               # Manual scan verification
node bin/cli.js scan --json        # Scan with machine-readable output
node bin/cli.js check --path <dir> # Check for updates manually
```

## Test File Organization

**No dedicated test directory exists.** The project has `scripts/src/` and `scripts/bin/` only.

**Legacy test reference in `package.json`** (test fixtures not committed):
```json
{
  "scripts": {
    "test": "node test/fixtures/mods/Mod1/manifest.test.js && node test/fixtures/mods/Mod3_malformed/manifest.test.js",
    "scan": "node bin/cli.js --path test/fixtures/mods",
    "scan:json": "node bin/cli.js --path test/fixtures/mods --json"
  }
}
```

The referenced `test/fixtures/mods/` directory does not exist in the committed repository. These npm scripts serve as documentation for what a local test setup would look like.

## Testing Strategy (Manual)

**Primary verification method:** Direct CLI invocation against a real Stardew Valley mods directory or a local test fixture.

### CLI Verification Pattern

1. **Run the command** with expected arguments
2. **Inspect human-readable output** for correctness
3. **Re-run with `--json` flag** to verify structured output

**Scan verification:**
```bash
node scripts/bin/cli.js scan --path <test-mods-dir>
# Expected: formatted table with Name, Version, Source columns
# Expected: "Found N mods in <dir>. M skipped."
node scripts/bin/cli.js scan --path <test-mods-dir> --json
# Expected: JSON with scanned_at, mods_dir, mods[], skipped[]
```

**Check verification:**
```bash
node scripts/bin/cli.js check --path <test-mods-dir> --json
# Expected: JSON with checked_at, mods_dir, mods[].update_status, summary
```

**Edge case files** verified manually by creating mod directories with:
- Missing `manifest.json` → appears in `skipped[]`
- Malformed `manifest.json` → `{ error: "malformed manifest.json" }`
- Nested mods (SVE-style) → detected via sub-directory manifest scan
- Empty mods directory → `{ mods: [], skipped: [] }`

## JSON Output Mode for Machine Verification

Every CLI command supports `--json` for structured output, enabling automated verification:

```bash
# Verify scan output programmatically
$ node scripts/bin/cli.js scan --path <dir> --json
{
  "scanned_at": "2026-05-17T...",
  "mods_dir": "...",
  "mods": [
    {
      "id": "...",
      "name": "...",
      "version": "...",
      "update_keys": ["Nexus:1234"],
      "path": "...",
      "folderName": "..."
    }
  ],
  "skipped": [
    { "name": "...", "reason": "no manifest.json" }
  ]
}
```

```bash
# Verify check output
$ node scripts/bin/cli.js check --path <dir> --json
{
  "checked_at": "2026-05-17T...",
  "mods_dir": "...",
  "mods": [
    {
      "id": "...",
      "name": "...",
      "local_version": "...",
      "update_status": "up-to-date",
      "remote_version": "...",
      "download_url": "...",
      "source_type": "github",
      "source_key": "..."
    }
  ],
  "summary": {
    "total": 5,
    "up_to_date": 3,
    "update_available": 1,
    "newer": 0,
    "unsupported": 1,
    "errors": 0
  }
}
```

## Testability Patterns

### `_impl` Registry Pattern

Functions in `scripts/src/updater.js` use an internal `_impl` registry to allow monkey-patching for isolated testing:

```javascript
// Implementation-private registry
const _impl = {};

// Public function delegates to _impl if set, otherwise calls real impl
async function isGitRepo(dir) {
  return _impl.isGitRepo ? _impl.isGitRepo(dir) : _isGitRepo(dir);
}
_impl.isGitRepo = null; // allow override

async function gitCommit(modName, oldVersion, newVersion, cwd) {
  return _impl.gitCommit
    ? _impl.gitCommit(modName, oldVersion, newVersion, cwd)
    : _gitCommit(modName, oldVersion, newVersion, cwd);
}
_impl.gitCommit = null;
```

**Functions supporting `_impl` patching:**
- `isGitRepo()` — in `scripts/src/updater.js`
- `gitCommit()` — in `scripts/src/updater.js`
- `replaceMod()` — in `scripts/src/updater.js`

**To test in isolation:**
```javascript
const updater = require('./src/updater');
// Patch gitCommit to avoid real git operations
updater.gitCommit = async (name, oldV, newV, cwd) => `Mock commit for ${name}`;
```

### Fallback-First Design

Functions are designed to return `null` or degrade gracefully on failure rather than throw, making them easier to test without error mocking:

```javascript
// scripts/src/github.js — returns null on network error
try {
  response = await fetch(url, { ... });
} catch (e) {
  return null;
}

// scripts/src/manifest.js — returns error object
catch (e) {
  return { error: 'malformed manifest.json' };
}
```

## Error Recovery Documentation

**File:** `references/error-recovery.md`

This is the primary testing knowledge base. Documents battle-tested error patterns from updating 10+ mods through 4 different Nexus UI paths:

| Error Pattern | Section in error-recovery.md |
|--------------|------------------------------|
| Nexus download failures | `## Nexus Download Failures` |
| "Slow download button not found" | Specific sub-section with cause/check/fix |
| `about:blank` after download start | Documented as normal behavior |
| cmd.exe ~600 char limit for eval | JS code truncation fix |
| Zip extraction folder mismatch | Step-by-step fix |
| SMAPI install failures | Windows vs Linux/macOS paths |
| Git rollback issues | Reflog-based recovery |

## Init Validation

**File:** `references/init.md`

Provides a 9-step checklist (Step 0 through Step 9) for verifying the environment before any mod operations. Each step is independently verifiable:

- **Step 0:** Parse SMAPI console log — validates version detection
- **Step 3:** Install/find CLI — validates `node bin/cli.js scan` works
- **Step 4:** Verify prerequisites — validates Node.js, Git, OpenCLI
- **Step 7:** Initialize git repo — validates git operations
- **Step 8:** Verify SMAPI — validates SMAPI detection

## Edge Case Matrix

Test these scenarios manually during development:

| Scenario | Command | Expected Output |
|----------|---------|-----------------|
| Mods dir doesn't exist | `scan --path /nonexistent` | `{ mods: [], skipped: [] }` |
| Empty mods dir | `scan --path <empty>` | "No mods found" |
| Malformed manifest.json | `scan` | `Skipped: <name> (malformed manifest.json)` |
| Missing fields in manifest | `scan` | `Skipped: <name> (manifest.json missing required fields)` |
| Nested mod (SVE-style) | `scan` | Detected as one entry with folderName "parent/sub" |
| Mod with no update_keys | `check --json` | `update_status: "unsupported"` |
| Mod is newer than remote | `check` | `update_status: "newer"` |
| Git repo not initialized | `rollback` | Empty history, graceful exit |
| Nexus rate-limiting | `check` | Graceful per-mod error handling |

## Coverage Requirements

**None enforced.** No coverage tool configured. Coverage is ad-hoc — developers verify by running commands and inspecting output.

---

*Testing analysis: 2026-05-17*
