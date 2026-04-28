# Mod ID Lookup

When installing or updating mods, you often know the **mod name** but need the **Nexus ID** to form the URL:

```
https://www.nexusmods.com/stardewvalley/mods/{modId}
```

This reference provides quick ID lookup for 260+ mods.

## Quick Search

```bash
# Search by mod name (case-insensitive)
grep -i "<mod-name>" references/mod-id-lookup.md

# Search by UniqueID
grep -i "<UniqueID>" references/mod-id-lookup.md

# Search by Nexus ID (exact)
grep "^{id}," references/mod-id-lookup.md
```

## Common Mods Quick Reference

| Nexus ID | Mod Name | UniqueID | GitHub |
|----------|----------|----------|--------|
| 1915 | Content Patcher | Pathoschild.ContentPatcher | — |
| 3753 | Stardew Valley Expanded | FlashShifter.StardewValleyExpandedCP / SVECode / SVE-FTM | — |
| 3231 | Farm Type Manager | Esca.FarmTypeManager | Esca-MMC/FarmTypeManager |
| 2400 | SMAPI | Pathoschild.SMAPI | Pathoschild/SMAPI |
| 5098 | Generic Mod Config Menu | spacechase0.GenericModConfigMenu | — |
| 541 | Lookup Anything | Pathoschild.LookupAnything | — |
| 518 | Chests Anywhere | Pathoschild.ChestsAnywhere | — |
| 999 | Portraiture | Platonymous.Portraiture | — |
| 963 | SkullCavernElevator | lestoph.SkullCavernElevator | — |
| 1232 | Pony Weight Loss Program | BadNetCode.PonyWeightLossProgram | — |
| 20391 | Yet Another Fishing Mod | NeverToxic.YetAnotherFishingMod | — |
| 15223 | Passable Crops | NCarigon.PassableCrops | — |
| 3109 | AutomaticGates | Rakiin.AutomaticGates | — |
| 8897 | Visible Fish | shekurika.VisibleFish | — |
| 5463 | AutoWater | Pickle.AutoWater | — |
| 1348 | SpaceCore | spacechase0.SpaceCore | — |
| 9246 | Alternative Textures | PeacefulEnd.AlternativeTextures | — |
| 9969 | Fashion Sense | PeacefulEnd.FashionSense | — |
| 8626 | Custom Companions | PeacefulEnd.CustomCompanions | — |
| 7286 | Ridgeside Village | Rafseazz.RSVCP | — |

## When ID Not Found

If a mod is not in this table:

1. **Nexus search:** `https://www.nexusmods.com/stardewvalley/mods/search/?search=<mod-name-urlencoded>`
2. **Open the page** and extract the ID from the URL: `nexusmods.com/stardewvalley/mods/{id}`
3. **Cross-reference** with the mod's `manifest.json` → `UpdateKeys` → Nexus ID

## Category Codes

From the CSV database, mods are categorized as:

| Category | Description |
|----------|-------------|
| 框架 | Framework / dependency mod |
| 美化 | Visual / cosmetic |
| 扩展 | Content expansion |
| 功能 | Gameplay features |
| 地图 | Map modifications |
| 汉化 | Chinese translation |
| 整合包 | Mod pack |
| 安全 | Save-safe |
| 热门 | Popular |

## Source

This lookup data originates from SMUI6's `ModsCoordinationDataBase.csv`, a community-maintained database of 260+ Stardew Valley mods with verified Nexus IDs, UniqueIDs, and GitHub repositories.
