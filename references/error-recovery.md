# Error Recovery — Real Patterns & Fixes

Battle-tested error patterns from updating 10+ mods through 4 different Nexus UI paths.

## Nexus Download Failures

### "Slow download button not found"
**Cause:** Page is not on `?tab=files&file_id=XXX`. The `mod-file-download` component only exists on specific file pages.
**Check:** `opencli browser eval "document.querySelector('mod-file-download') ? 'found' : 'not-found'"`
**Fix:** Trace back which path step failed — did the popup click work? Did the manual click work? Re-run the path detection logic from the beginning.

### `.click()` on download-modal buttons does nothing
**Cause:** Nexus Web Component `<download-modal>` uses framework-level event listeners (React/Vue). DOM-level `.click()` and `dispatchEvent(MouseEvent)` are ignored.
**Status:** No programmatic fix known. Steps 1-2 of Path C must be done manually.
**After manual steps:** Once the "Download mod file" popup appears, automation can resume (popup Download click + Slow download work fine).

### Browser navigates to about:blank after download starts
**Cause:** Normal Nexus behavior — the file page redirects to about:blank after triggering the download.
**Fix:** This is fine. The download proceeds. Just re-open the Nexus page if you need to continue working.

### JS code truncated — SyntaxError: Unexpected end of input
**Cause:** `opencli browser eval` goes through cmd.exe which has ~600 char limit.
**Fix:** Split complex JS into multiple shorter `eval` calls. Example: don't combine DT walking + filtering + clicking in one giant expression — do detection in one call, clicking in another.

### Download timeout / file never appears
**Cause:** Chrome "Save As" dialog is blocking the download.
**Fix:** Chrome Settings → Downloads → uncheck "Ask where to save each file before downloading". This MUST be done before any Nexus download attempt.

### URL with `&` passed to `opencli browser open` breaks
**Cause:** bash interprets `&` as background operator before passing to cmd.exe.
**Fix:** Use alternative navigation:
```bash
opencli browser eval "window.location.href = 'https://...?tab=files&file_id=12345'"
```

## Extraction & File Replacement

### replaceMod fails — "no matching folder found in zip"
**Cause:** Zip internal folder name doesn't match local mod folder name.
**Example:** SVE zip has `Stardew Valley Expanded Code/` but local is `StardewValleyExpanded/`.
**Fix:** Extract zip manually, then copy files by content type matching (code → code, [CP] → [CP], [FTM] → [FTM]).
**Prevention:** After download, check zip contents before running replaceMod:
```bash
powershell -c "Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::OpenRead('<zip>').Entries | Select-Object -First 10 FullName"
```

### EBUSY file lock during extraction/copy
**Cause:** Game is running and holding file locks on mod DLLs.
**Fix:** 
1. Wait a few seconds and retry (temporary lock may clear)
2. If persistent: ask user to close the game, then retry

### Zip is actually .crdownload (incomplete)
**Cause:** Polling detected the file too early.
**Fix:** The download poller already handles this — it waits for `.crdownload` disappearance + 3 consecutive stable-size checks. If you're doing manual polling, always check for `.crdownload` extension first.

## Git Issues

### execSync('git ...') fails with ENOENT on Windows
**Cause:** `spawn('git', args, {shell: true})` resolves through cmd.exe which can fail.
**Fix:** Always use `execSync` for git commands on Windows:
```js
const { execSync } = require('child_process');
execSync(`git -C "${modsDir}" add "${modPath}"`, { encoding: 'utf-8' });
```

### Git commit message format
Always use: `Update <ModName> v<old> → v<new>`

Example: `Update UI Info Suite 2 v2.3.4 → v2.3.7`

## Source Detection

### Mod shows "Unsupported" but has update_keys
**Check:** Is the UpdateKey format case-matching the detection pattern?
- `Nexus:15223` ≠ `nexus:15223` without `/i` flag
- `GitHub:owner/repo` ≠ `github:owner/repo` without `/i` flag
**Fix:** Both Nexus and GitHub patterns must use case-insensitive regex (`/i`).

### Mod skipped with "malformed JSON" error
**Check:** Does the manifest.json have comments or trailing commas?
**Fix:** Apply `sanitizeJson()` pipeline. SMAPI spec allows comments in manifest.json.

### Mod skipped with "no manifest.json"
**Check:** Is this a nested mod (parent folder without manifest, sub-folders with)?
**Fix:** Scanner should check one level of subdirectories when parent has no manifest.

## Version Comparison

### Alpha/pre-release version flagged as "Update available" falsely
**Example:** Local `1.12.1-alpha.20240304` vs remote `1.12.1`.
**Cause:** `semver.lt('1.12.1-alpha.20240304', '1.12.1')` returns `true` because semver treats pre-release tags as lower than the release version.
**Status:** This is correct semver behavior but wrong UX. The mod is actually up-to-date (alpha is a pre-release of the same content). Needs custom logic to detect "local is pre-release of the remote version" pattern.
