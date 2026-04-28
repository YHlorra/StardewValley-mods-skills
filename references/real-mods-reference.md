# Real Mods Reference — Concrete Examples per UI Path

This is a lookup table of real mods and which UI path they follow.
Use this to verify path detection: if you think a mod should be Path X, check it behaves like these examples.

## Nexus URL Pattern — Universal

**Every Nexus mod follows the same structure.** Only the numeric ID changes:

| Page | URL |
|------|-----|
| Mod主页 | `https://www.nexusmods.com/stardewvalley/mods/{modId}` |
| 文件列表 | `https://www.nexusmods.com/stardewvalley/mods/{modId}?tab=files` |
| 具体文件 | `https://www.nexusmods.com/stardewvalley/mods/{modId}?tab=files&file_id={fileId}` |

This means: **if you know the Nexus mod ID, you know the URL.** 90% of mod interaction is just substituting the ID into these templates. The download pipeline (4 UI paths → Slow download → extract) is identical regardless of mod ID.

### Known Mod ID Quick Reference

| Mod Name | Nexus ID | UI Path |
|----------|----------|---------|
| Content Patcher | 1915 | C (download-modal) |
| Stardew Valley Expanded | 3753 | D (files tab) |
| Farm Type Manager | 3231 | A (popup) |
| Generic Mod Config Menu | 5098 | A (popup) |
| Lookup Anything | 541 | B (direct jump) |
| Pony Weight Loss Program | 1232 | B (direct jump) |
| SkullCavernElevator | 963 | B (direct jump) |
| Chests Anywhere | 518 | A (popup) |
| Portraiture | 999 | A (popup) |
| Passable Crops | 15223 | A (popup) |
| Yet Another Fishing Mod | 20391 | A (popup) |
| AutomaticGates | 3109 | Unknown (already up-to-date) |
| Visible Fish | 8897 | Unknown (already up-to-date) |
| AutoWater | 5463 | Unknown (dev version) |

## Path A — Old UI Popup

| Mod | Nexus ID | Remote Version | Local Version | Notes |
|-----|----------|---------------|---------------|-------|
| Farm Type Manager | 3231 | 1.26.1 | 1.22.0 | Classic popup path |
| Yet Another Fishing Mod | 20391 | 1.2.0 | 1.1.2 | Standard old UI |
| Generic Mod Config Menu | 5098 | 1.16.0 | 1.12.0 | Had `/* */` comments in manifest |
| Portraiture | 999 | 1.12.1 | 1.12.1-alpha.20240304 | Alpha version false positive |
| Passable Crops | 15223 | 1.2.3 | 1.1.9 | `nexus:15223` (lowercase, fixed with /i) |

## Path B — Direct Jump (no popup)

| Mod | Nexus ID | Remote Version | Local Version | Notes |
|-----|----------|---------------|---------------|-------|
| Lookup Anything | 541 | 1.55.0 | 1.45.3 | Jumps directly to file_id |
| Pony Weight Loss Program | 1232 | 1.0.0 | 0.8.2 | Previously duplicate dirs |
| SkullCavernElevator | 963 | 1.6.2 | 1.6.1 | Clean direct jump |

## Path C — download-modal (New UI)

| Mod | Nexus ID | Remote Version | Local Version | Notes |
|-----|----------|---------------|---------------|-------|
| Content Patcher | 1915 | 2.9.1 | 2.3.0 | ONLY mod using new UI. Steps 1-2 must be manual. |

## Path D — Files Tab Listing

| Mod | Nexus ID | Remote Version | Local Version | Notes |
|-----|----------|---------------|---------------|-------|
| Stardew Valley Expanded | 3753 | 1.15.11 | 1.14.46 | 3 sub-mods, 651 files. DT matching excludes farm/wallpaper/translation/grampleton. Zip folder name mismatch (Code → StardewValleyExpanded). |

## GitHub-Sourced Mods

| Mod | Source | Remote Version | Local Version | Notes |
|-----|--------|---------------|---------------|-------|
| UI Info Suite 2 | GitHub:Annosz/UIInfoSuite2 | v2.3.7 | 2.3.4 | `GitHub:` case fix. Release asset: .zip download. |
| Farm Type Manager | GitHub:Esca-MMC/FarmTypeManager | 1.26.1 | Auto | Has GitHub URL in UpdateKeys |
| Chests Anywhere | GitHub:Pathoschild/ChestsAnywhere | 1.30.1 | Auto | Pathoschild mods use GitHub |

## Mods Without Updates (auto-managed)

| Mod | Source | Status |
|-----|--------|--------|
| AutomaticGates | Nexus:3109 | Up-to-date |
| Visible Fish | Nexus:8897 | Up-to-date (0.4.2) |
| SMAPI | GitHub:Pathoschild/SMAPI | Handled by `setup-smapi` subcommand — auto download & install |

## Special Cases

| Mod | Issue | Handling |
|-----|-------|----------|
| AutoWater | Local version newer than remote (dev build) | Status: "Newer (dev)", skip |
| SMAPI built-in mods | ConsoleCommands, SaveBackup — `UniqueId` with lowercase d | Skipped by scanner (no UpdateKeys) |
| SMAPI installer | `SMAPI 4.0.8 installer` folder in Mods/ | Not a mod, skipped by scanner (no .dll entry) |

## Version Check Flow for Each Mod Type

### GitHub mods
```
manifest.UpdateKeys → detectGitHubSource() → fetchLatestRelease(owner, repo)
→ GET https://api.github.com/repos/{owner}/{repo}/releases/latest
→ Cache: .stardew-mod-kit/cache/github-{owner}-{repo}.json (1h TTL)
→ compareVersions(local, remote tag_name)
→ Download: release assets[0].browser_download_url
```

### Nexus mods
```
manifest.UpdateKeys → detectNexusSource() → fetchNexusPage(id)
→ opencli browser open → eval extract version from page → parse
→ compareVersions(local, remote)
→ Download: browser automation through one of 4 UI paths
```
