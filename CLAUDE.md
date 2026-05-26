# AGENTS.md / CLAUDE.md

StardewValley-mods-skills — Claude Code skill for managing Stardew Valley mod updates and installation.

## Project Purpose

End-to-end mod management: scan local mods → check Nexus/GitHub for updates → download → extract → replace → git commit. Supports fresh install from Nexus mod ID.

## Startup Workflow

Before writing code:
1. Read this file
2. Read .planning/codebase/STACK.md and .planning/codebase/ARCHITECTURE.md
3. Run: `cd scripts && npm install`
4. Read feature_list.json

## Working Rules

- One feature at a time — no parallel implementation
- Verification required before claiming done
- Update progress before ending session
- CLI test: `node scripts/bin/cli.js --help`
- All source in scripts/src/, entry point scripts/bin/cli.js

## Required Artifacts

- `feature_list.json`: Feature state tracker (update after each session)
- `progress.md`: Session continuity log
- `init.sh`: Standard startup and verification

## Definition of Done

A feature is done when:
- [ ] Implementation complete
- [ ] Manual verification: `node scripts/bin/cli.js scan --path <test-dir>`
- [ ] Evidence recorded in feature_list.json
- [ ] Git commit with descriptive message

## Verification Commands

```bash
# CLI smoke test
node scripts/bin/cli.js --help

# Scan test
node scripts/bin/cli.js scan

# Check mod updates (requires SMAPI)
node scripts/bin/cli.js check

# Nexus path check (requires OpenCLI + Chrome)
opencli doctor
```

## End of Session

Before ending:
1. Update progress.md
2. Update feature_list.json
3. Record blockers/risks
4. Commit with descriptive message
