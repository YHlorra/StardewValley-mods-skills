# Installing New Mods from Nexus

The download→extract→place pipeline is identical whether updating or installing fresh.
The only difference: no local version to compare, and no existing folder to replace.

## The Universal Nexus URL Pattern

**Every Nexus mod follows the same URL structure:**

```
Mod page:     https://www.nexusmods.com/stardewvalley/mods/{modId}
Files tab:    https://www.nexusmods.com/stardewvalley/mods/{modId}?tab=files
File page:    https://www.nexusmods.com/stardewvalley/mods/{modId}?tab=files&file_id={fileId}
```

This means: **to install ANY Nexus mod, you just need the mod ID number.** The browser automation is the same regardless of which mod it is. The 4 UI paths work identically — only the page content differs.

## Install Workflow

### Given: Nexus Mod ID

```
User says: "install Chests Anywhere" or "install Nexus:518"
→ You know: modId = 518
→ URL: https://www.nexusmods.com/stardewvalley/mods/518
```

### Step 1: Open mod page and detect UI path

```
opencli browser open "https://www.nexusmods.com/stardewvalley/mods/{modId}"
→ Check for download-modal (Path C) or #action-manual (Path A/B/D)
→ Follow the appropriate path from nexus-ui-paths.md
```

### Step 2: Check dependencies (MANDATORY — stop here if missing)

**Before downloading, always check what this mod requires.** The requirements popup appears after clicking "Manual" on Path A mods. For non-Path-A mods, check the mod's Nexus page description.

1. After clicking Manual, the `.mfp-content` popup lists required mods with links:
   ```js
   // Extract dependency names from the popup
   document.querySelectorAll('.mfp-content a').forEach(a => {
     if (a.href.includes('/mods/')) console.log(a.textContent.trim());
   });
   ```

2. Compare against already-installed mods:
   ```bash
   node scripts/bin/cli.js scan --json 2>/dev/null | node -e "..." 
   ```
   Or check `scripts/mods.json` cache for the list of installed UniqueIDs/Names.

3. **Stop and ask the user:**
   ```
   This mod requires:
     ✅ Content Patcher (already installed)
     ❌ Json Assets (NOT installed — Nexus:1720)
     ❌ Mail Framework Mod (NOT installed — Nexus:1536)

   Install the 2 missing prerequisites first, or abort?
   ```

4. If user chooses to install missing deps — recurse into the same install flow for each missing mod.
5. If user aborts — stop. Do not continue to Step 3.

### Step 3: Download

Same as update — browser downloads .zip to the downloads directory.

### Step 4: Determine target folder name

Unlike updates, a fresh install doesn't have an existing folder. Options:

1. **Read the zip contents** to find the top-level folder name:
   ```bash
   powershell -c "Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::OpenRead('<zip>').Entries | Select-Object -First 5 FullName"
   ```
   The first path segment is the mod folder name.

2. **Create the folder** in Mods directory:
   ```bash
   mkdir "<mods-dir>/<folder-name>"
   ```

### Step 5: Extract and place

```bash
powershell -c "Expand-Archive -Path '<zip>' -DestinationPath '<mods-dir>/<folder-name>' -Force"
```

If the zip contains nested folders (common: `ModName-version/ModName/...`), move files up one level so `manifest.json` is directly in the target folder.

### Step 6: Verify

```bash
node scripts/bin/cli.js scan --path "<mods-dir>"
```

The new mod should appear in the scan results.

### Step 7: Git commit

```bash
git -C "<mods-dir>" add "<folder-name>"
git -C "<mods-dir>" commit -m "Install <ModName> v<version>"
```

## Install from GitHub

GitHub mods are even simpler — direct download, no browser needed:

```bash
# 1. Fetch latest release info
curl -s "https://api.github.com/repos/{owner}/{repo}/releases/latest"

# 2. Download the .zip asset
curl -L -o "<downloads-dir>/<mod>.zip" "<browser_download_url>"

# 3. Extract same as Nexus
```

## Mod ID Lookup

If the user says "install <mod name>" without a Nexus ID:

1. **Check if it's in the known mods reference** → `real-mods-reference.md`
2. **Search Nexus Mods:** `https://www.nexusmods.com/stardewvalley/mods/search/?search=<mod-name>`
3. **Ask user** for the Nexus page URL or mod ID

## Batch Install Pattern

Since the pipeline is ID-driven, installing multiple mods is just a loop:

```
for each modId in [1915, 541, 518, 5098]:
  1. Open page
  2. Detect UI path
  3. Download
  4. Extract
  5. Git commit
```

The same UI path detection runs per mod — some will be Path A, others Path B, etc.

## What Changes vs Update

| Aspect | Update | Fresh Install |
|--------|--------|---------------|
| Version check | Compare local vs remote | None (just get latest) |
| Target folder | Already exists | Create from zip structure |
| replaceMod | Overwrites files | Places all files fresh |
| Git | Commit as "Update X vA→vB" | Commit as "Install X vA" |
| Special cases | SVE nested dirs, zip folder mismatch | Same — zip may have nested folder |
