# Initialization & Path Discovery

Run this procedure when starting work in a new environment, or when paths may have changed.
**This skill handles everything from zero** — no prior CLI installation required.

## Quick Summary: Init Checklist

```
□ Step 0: Try SMAPI console log (fastest path)
□ Step 1: Find Stardew Valley game path
□ Step 2: Locate Mods directory
□ Step 3: Install/find stardew-mod-kit CLI
□ Step 4: Verify system prerequisites (Node.js, Git, OpenCLI, PowerShell)
□ Step 5: Verify OpenCLI browser connection + Chrome settings
□ Step 6: Verify Nexus Mods login
□ Step 7: Initialize git repo in Mods directory
□ Step 8: Verify/install SMAPI
□ Step 9: Configure download directory
□ Final: Set session state
```

---

## Step 0: Parse SMAPI Console Log (Fastest Path)

If the user has a running SMAPI console or can paste its startup output, parse it. **This is the richest single data source** — it gives you everything in one shot:

```
[SMAPI] SMAPI 4.5.2 with Stardew Valley 1.6.15 build 24356 on Windows 11 (10.0.26100.0)
[SMAPI] Mods go here: <game-path>\Mods
[SMAPI] Loaded 17 mods:
[SMAPI]    <ModName> <Version> by <Author> | <Description>
...
[SMAPI] Loaded 2 content packs:
[SMAPI]    <PackName> <Version> by <Author> | for <Framework> | <Description>
[SMAPI]    Skipped mods
[SMAPI]       - <Name> because <reason>
```

### Extract from SMAPI log:

| Line Pattern | What to Extract |
|-------------|----------------|
| `SMAPI X.Y.Z with Stardew Valley A.B.C` | SMAPI version, game version |
| `Mods go here: <path>` | **MODS_DIR** — definitive, no guesswork |
| `Loaded N mods:` ... `<Name> <Version> by <Author>` | Complete mod list with exact names and versions |
| `Loaded N content packs:` ... `<Name> <Version> by <Author>` | Content pack list |
| `Skipped mods` ... `- <Name> because <reason>` | Why certain folders were skipped |
| `on Windows/Mac/Linux` | Platform for path conventions |

### How to get SMAPI log:

1. **User has game running:** Ask them to copy the SMAPI console text from startup (the first ~50 lines)
2. **User can run game:** `cd <game-path> && StardewModdingAPI.exe` — captures startup output
3. **Fallback:** Continue to Step 1 for manual path discovery

### Cross-reference with scan results:

The SMAPI log gives you the **ground truth** — exact mod names, exact versions, exact mods directory. After running `node bin/cli.js scan`, compare:
- SMAPI lists a mod but scan misses it → scanner bug or nested directory issue
- Scan finds a mod but SMAPI doesn't load it → manifest parsing error or skipped folder
- Version mismatch → scanner may have picked up wrong manifest (nested vs parent)

---

## Step 1: Find Stardew Valley Game Path

Try these methods in order:

### 1a. Steam Registry (Windows)

```bash
reg query "HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 413150" /v InstallLocation 2>nul
```

Stardew Valley Steam App ID is `413150`. The registry key may also be under `HKEY_CURRENT_USER`.

### 1b. Check common paths

```
C:\Program Files (x86)\Steam\steamapps\common\Stardew Valley
D:\SteamLibrary\steamapps\common\Stardew Valley
E:\SteamLibrary\steamapps\common\Stardew Valley
~/Library/Application Support/Steam/steamapps/common/Stardew Valley  (macOS)
~/.steam/steam/steamapps/common/Stardew Valley                       (Linux)
```

### 1c. Ask user

If neither registry nor common paths work, ask: "你的 Stardew Valley 游戏安装在哪个目录？"

---

## Step 2: Locate the Mods Directory

Default: `<game-path>/Mods`

SMAPI always loads mods from `Mods/` under the game root. This is almost always correct. Verify by checking that the directory exists and contains subdirectories with `manifest.json` files.

---

## Step 3: Install Node.js Dependencies

The CLI is bundled inside this skill's `scripts/` directory. You just need to install the npm dependencies.

```bash
cd <skill-dir>/scripts && npm install
```

This installs `dotenv` and `semver` — the only external npm packages needed. Everything else is plain Node.js.

Verify with:

```bash
node <skill-dir>/scripts/bin/cli.js --help
```

Should show: `scan`, `check`, `update`, `rollback`, `setup-smapi`.

> **Note:** `<skill-dir>` is the path to this skill's root directory (where SKILL.md lives). All subsequent commands run from this directory.

---

## Step 4: Verify System Prerequisites

Run all checks. For each missing item, guide the user before continuing.

```bash
node --version          # v18+
git --version           # any recent
opencli --version       # v1.7.8+
powershell -c "Get-Command Expand-Archive"  # Windows: should exist
```

| Tool | Min Version | Install if missing |
|------|-------------|-------------------|
| Node.js | v18+ | `winget install OpenJS.NodeJS.LTS` or https://nodejs.org |
| Git | any | `winget install Git.Git` or https://git-scm.com |
| OpenCLI | v1.7.8+ | `npm install -g @jackwener/opencli` |
| Chrome | any | https://www.google.com/chrome/ (required by OpenCLI) |
| PowerShell | built-in | Windows built-in (for `Expand-Archive`) |

### OpenCLI post-install setup

After installing OpenCLI, the user must launch the browser bridge **once** before use:

```
opencli browser open "about:blank"
```

This starts the Chrome browser engine. Keep Chrome visible — it must remain open for the skill to interact with Nexus Mods.

---

## Step 5: Verify OpenCLI Browser Connection & Chrome Settings

### 5a. Browser bridge check

```bash
opencli browser eval "document.title"
```

Should return a page title (Nexus or blank). If it returns a connection error:
- The browser bridge isn't running — ask user to run `opencli browser open "about:blank"` first
- If that also fails: `opencli doctor` to diagnose

### 5b. Chrome download settings

**Critical:** Chrome must NOT show the "Save As" dialog. This blocks all automated downloads.

Ask the user to check: Chrome → Settings → Downloads → **uncheck** "Ask where to save each file before downloading"

Without this, every Nexus download will hang waiting for a manual "Save" click.

---

## Step 6: Verify Nexus Mods Login

```bash
opencli browser eval "document.cookie.indexOf('nexusmods_session') !== -1 ? 'logged-in' : 'NOT-logged-in'"
```

If NOT logged in:
1. Open Nexus Mods in the OpenCLI browser: `opencli browser open "https://www.nexusmods.com"`
2. Ask user to log in manually (we never handle credentials)
3. Re-run the login check after user confirms

Nexus requires login to access the "Slow download" option.

---

## Step 7: Initialize Git Repo in Mods Directory

```bash
git -C "<mods-dir>" rev-parse --git-dir 2>/dev/null
```

If it's not a git repo yet, the skill creates one:

```bash
git -C "<mods-dir>" init
git -C "<mods-dir>" add -A
git -C "<mods-dir>" commit -m "Initial commit: current mod state"
```

**Why git?** Every mod update creates a git commit. This enables:
- Rollback to any previous version
- History of what was updated when
- Safe recovery if an update breaks something

---

## Step 8: Verify or Install SMAPI

SMAPI is the mod loader — without it, no mods work. It's installed in the **game root**, NOT in Mods/.

### 8a. Check if SMAPI is installed

```bash
ls "<game-path>/StardewModdingAPI.exe"
ls "<game-path>/StardewModdingAPI.dll"
```

### 8b. Read SMAPI version

```bash
powershell -c "(Get-Item '<game-path>/StardewModdingAPI.dll').VersionInfo.ProductVersion"
```

Strip the build metadata suffix (`+...` → keep only `X.Y.Z`).

Latest version reference: [Nexus:2400](https://www.nexusmods.com/stardewvalley/mods/2400) or [GitHub Releases](https://github.com/Pathoschild/SMAPI/releases)

### 8c. If SMAPI is NOT installed

The CLI handles SMAPI installation end-to-end:

```bash
# Check what the CLI sees
node scripts/bin/cli.js setup-smapi --check --path "<game-path>"

# Full install (auto: download → extract → run installer → output Steam config)
node scripts/bin/cli.js setup-smapi --path "<game-path>"
```

The CLI:
1. Downloads the latest SMAPI release from GitHub (`SMAPI-x.x.x-installer.zip`)
2. Extracts it to a temp directory
3. Runs the official `install on Windows.bat` (auto-detects game path)
4. Outputs the exact Steam launch option
5. Cleans up old `SMAPI X.X.X installer/` folders from Mods

### 8d. Configure Steam Launch Options

The SMAPI installer outputs the exact Steam launch option. Format:

```
"<game-path>\StardewModdingAPI.exe" %command%
```

**Rules:** Quotes required, `%command%` required, no extra spaces or line breaks.

**To set:** Steam → right-click Stardew Valley → Properties → Launch Options → paste the command.

Without this, launching from Steam runs the vanilla game without mods.

### 8e. Update SMAPI

```bash
node scripts/bin/cli.js setup-smapi --path "<game-path>"
# Re-running when up-to-date is a no-op. Use --force to reinstall.
node scripts/bin/cli.js setup-smapi --path "<game-path>" --force
```

→ Full SMAPI reference: [smapi.md](smapi.md)

---

## Step 9: Configure Download Directory

Nexus mods download via the OpenCLI browser into a directory the CLI monitors.

### 9a. Determine the download directory

The download directory is set by the `STARDEW_MOD_KIT_DOWNLOAD_DIR` environment variable (via `.env` file in the CLI directory).

Check what's currently configured:

```bash
grep STARDEW_MOD_KIT_DOWNLOAD_DIR scripts/.env 2>/dev/null || echo "Not configured"
```

If not configured:

```bash
# Copy the example env file if it exists
cp scripts/.env.example scripts/.env 2>/dev/null

# Edit .env to set the download directory
# STARDEW_MOD_KIT_DOWNLOAD_DIR should point to your browser's download folder
```

### 9b. Common download directory locations

| Platform | Typical Path |
|----------|-------------|
| Windows | `C:\Users\<user>\Downloads` |
| macOS | `~/Downloads` |
| Linux | `~/Downloads` |

### 9c. Browser download directory must match

The directory configured in `STARDEW_MOD_KIT_DOWNLOAD_DIR` **must match** Chrome's actual download directory. Check Chrome → Settings → Downloads → Location.

If they don't match, downloaded files won't be found by the CLI.

---

## After Init — Set Session State

Store these values so the rest of the session doesn't need to re-discover them:

```
GAME_PATH   = <discovered game path>
MODS_DIR    = <discovered mods dir>
SKILL_DIR   = <this skill's root directory>
SMAPI_VER   = <SMAPI version, e.g. 4.5.2>
DOWNLOAD_DIR = <configured download directory>
```

All subsequent commands use these variables. **Never hardcode absolute paths in commands.**

## What If Something Goes Wrong

| Symptom | Check |
|---------|-------|
| CLI scan returns empty | Wrong Mods path? Try Step 2 again |
| opencli commands timeout | Browser bridge not running? Run `opencli browser open "about:blank"` |
| Nexus shows "Adult content" warning | User must dismiss it once; the setting persists |
| Download never appears | Step 5b: Chrome "Save As" dialog may be blocking |
| setup-smapi fails | Check game path is correct; ensure game is not running |
| Git commit fails | Check `git config user.name` and `user.email` are set |

## Smart Init — Skip What's Already Done

On subsequent invocations, skip steps where the state is still valid:

- **Game path exists** → skip Step 1
- **CLI responds** → skip Step 3
- **opencli eval works** → skip Step 5
- **Nexus logged in** → skip Step 6
- **Git repo exists** → skip Step 7
- **SMAPI installed + up-to-date** → skip Step 8

Only re-run the full init when paths change or something breaks.
