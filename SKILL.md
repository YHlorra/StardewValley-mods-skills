---
name: StardewValley-mods-skills
description: >
  Update and install Stardew Valley mods end-to-end.
  Scan mods with descriptions, check updates via SMAPI, download Nexus mods via OpenCLI browser,
  extract, replace files, and git commit. Supports fresh install from Nexus mod ID with dependency pre-flight.
  Trigger: user asks to update/install/check Stardew Valley mods (Chinese or English).
triggers:
  - 更新星露谷mod
  - 更新mod
  - 升级星露谷
  - update stardew mods
  - update my mods
  - check mod updates
  - 检查mod更新
  - 安装星露谷mod
  - 安装mod
  - install stardew mod
  - install mod
tags: [stardew-valley, nexus, gaming, cli]
---

# Stardew Valley Mod Updater

## Before Anything Else — Initialize (MANDATORY)

**Always run init first** — even if the user just says "update mods."
The init procedure discovers and configures everything needed: game path, Mods directory, dependencies, OpenCLI connection, Nexus login, SMAPI status, download directory.

The skill handles initialization from zero:
- No dependencies → `cd scripts && npm install`
- No SMAPI → auto-download + install + configure Steam
- No OpenCLI → guide installation
- No download directory → configure `.env`

→ See [references/init.md](references/init.md) — 9-step init with checklist

## Core Commands

```bash
node scripts/bin/cli.js scan        [--path <mods-dir>] [--json]
node scripts/bin/cli.js check       [--path <mods-dir>] [--json]
node scripts/bin/cli.js install     <mod-id> [--path <mods-dir>]
node scripts/bin/cli.js update      <mod-name> [--path <mods-dir>]
node scripts/bin/cli.js rollback    <mod-name> [--path <mods-dir>]
node scripts/bin/cli.js setup-smapi [--path <game-dir>] [--check] [--force] [--json]
```

- All commands run from the skill root directory
- `--path` — mods directory (defaults to discovered mods dir)
- All commands accept `--json` for machine-readable output

## Update Workflow

```
1. check → identify mods with "Update available"
2. update each → full pipeline: version check → download → extract → replace → git commit
3. check again → confirm all show "Up-to-date"
```

GitHub-sourced mods are fully automated (Node.js fetch).
Nexus-sourced mods use OpenCLI browser automation. See [references/nexus-ui-paths.md](references/nexus-ui-paths.md).

## Install New Mods

The CLI's `update` command requires an existing mod. To install a **brand new mod** from Nexus, use the browser automation pipeline directly:

```
Given a Nexus mod ID:
1. Open https://www.nexusmods.com/stardewvalley/mods/{modId}
2. Detect UI path (same 4-path decision tree as update)
3. ⚠️ Check dependencies — compare requirements popup against installed mods, ask user
4. Download via browser automation
5. Read zip structure to determine folder name
6. Extract to Mods directory
7. git commit as "Install <ModName> v<version>"
```

All Nexus mods follow the same URL pattern — only the ID changes. See [references/install-new-mod.md](references/install-new-mod.md).

## Rollback

```bash
node scripts/bin/cli.js rollback "<Mod Name>"
```

Shows git history for the mod, prompts for commit hash, restores files, commits the rollback.

## Architecture

The CLI is built as a pipeline:

| Step | Source | What it does |
|------|--------|-------------|
| Scan | `scripts/src/scanner.js` | Discover mods from directory tree, capture descriptions |
| Parse | `scripts/src/manifest.js` | Read manifest.json with sanitization, extract Description |
| Check | `scripts/src/checker.js` → `smapi.js` | Run SMAPI --no-terminal, parse update output |
| Download | `scripts/src/downloader.js` | Get latest release (fetch for GitHub, browser for Nexus) |
| Detect | `scripts/src/nexus.js` / `github.js` | Identify update source from UpdateKeys (for update/download) |
| Update | `scripts/src/updater.js` | Extract zip → copy files → git commit |

## Key References

- [references/smapi.md](references/smapi.md) — SMAPI: install, Steam config, update, log parsing
- [references/init.md](references/init.md) — initialization, path discovery, SMAPI log parsing
- [references/nexus-ui-paths.md](references/nexus-ui-paths.md) — 4 UI paths, selectors, fallback logic
- [references/install-new-mod.md](references/install-new-mod.md) — install fresh mods from Nexus ID
- [references/manifest-parsing.md](references/manifest-parsing.md) — sanitizeJson rules, detection patterns
- [references/error-recovery.md](references/error-recovery.md) — known failures and fixes
- [references/real-mods-reference.md](references/real-mods-reference.md) — concrete mod examples per UI path
- [references/mod-id-lookup.md](references/mod-id-lookup.md) — Nexus ID quick lookup table
