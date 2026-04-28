# Manifest Parsing & Source Detection

Real-world SMAPI manifest.json files have quirks that naive JSON.parse cannot handle.

## sanitizeJson Pipeline

Before `JSON.parse`, apply these transformations in this exact order:

```js
function sanitizeJson(text) {
  return text
    .replace(/^\uFEFF/, '')                  // 1. Strip UTF-8 BOM
    .replace(/\r/g, '')                      // 2. Normalize CRLF → LF
    .replace(/^\s*\/\/.*$/gm, '')            // 3. Single-line // comments (line-start ONLY)
    .replace(/\/\*[\s\S]*?\*\//g, '')        // 4. Multi-line /* */ comments
    .replace(/,(\s*[}\]])/g, '$1');          // 5. Trailing commas
}
```

### Why Each Step Matters

1. **BOM (`\uFEFF`):** Windows tools often add a BOM to JSON files. `JSON.parse` rejects it.
2. **CRLF (`\r\n`):** The `//` comment regex uses `$` which matches before `\n` but not before `\r\n`. Without normalizing CRLF first, `//` comments at end of lines won't be stripped.
3. **`//` comments:** SMAPI's `manifest.json` spec allows `//` line comments. The regex MUST be `^\s*\/\/` (only at line start) — NOT `//.*` which would eat `//` inside URLs like `https://smapi.io/schemas/manifest.json`.
4. **`/* */` comments:** Some manifests have multi-line comment blocks.
5. **Trailing commas:** `[1,2,]` and `{"a":1,}` are valid in JavaScript but not JSON. Strip them with `,(\s*[}\]])` → `$1`.

## Real-World Examples

### GMCM (Generic Mod Config Menu) — required `/* */` stripping
```json
{
  /* this is a multi-line
     comment that must be stripped */
  "Name": "Generic Mod Config Menu",
  "Version": "1.12.0"
}
```

### Visible Fish — required `//` + trailing comma stripping
```json
{
  "Name": "Visible Fish",
  "Version": "0.4.2",
  // comment here
  "UpdateKeys": [ "Nexus:8897", ],
}
```

## UpdateKeys Source Detection

SMAPI mods declare their update source in `UpdateKeys` — an array of strings in `manifest.json`.

### GitHub Sources (case-insensitive prefix)

```js
// Patterns checked, in priority order:
const GITHUB_PATTERNS = [
  /^github:([^\/]+)\/([^\/]+)$/i,                 // github:owner/repo
  /^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)/i,  // GitHub URL
  /^([a-zA-Z0-9-]+)\/([a-zA-Z0-9-._]+)$/,          // bare owner/repo fallback
];
```

**Case sensitivity:** The `GitHub:` prefix can be `github:`, `GitHub:`, or `GITHUB:` — all are valid. Pattern 1 MUST have the `/i` flag.

**Real examples:**
- `GitHub:Annosz/UIInfoSuite2` → owner=Annosz, repo=UIInfoSuite2
- `github:Pathoschild/ChestsAnywhere` → owner=Pathoschild, repo=ChestsAnywhere
- `https://github.com/Esca-MMC/FarmTypeManager` → owner=Esca-MMC, repo=FarmTypeManager
- `Pathoschild/LookupAnything` → owner=Pathoschild, repo=LookupAnything (bare format)

### Nexus Sources (case-insensitive prefix)

```js
const NEXUS_PATTERN = /^Nexus:(\d+)$/i;
```

**Case sensitivity:** Can be `Nexus:15223` or `nexus:15223` — both valid. Use `/i` flag.

## UniqueID Field

SMAPI uses `UniqueID` (capital D). Some older mods or non-standard mods use `UniqueId` (lowercase d). The parser should accept both.

**Note:** SMAPI built-in mods (ConsoleCommands, SaveBackup) have `UniqueId` with lowercase d. These have no UpdateKeys and should be skipped — they update with SMAPI itself, not independently.

## Scanner: Nested Directory Support

Some mods are packaged as a parent folder containing multiple sub-mods:

```
Mods/
└── Stardew Valley Expanded/       ← no manifest.json here
    ├── StardewValleyExpanded/     ← manifest.json: UniqueID=FlashShifter.SVECode
    ├── [CP] Stardew Valley Expanded/  ← manifest.json: UniqueID=FlashShifter.StardewValleyExpandedCP
    └── [FTM] Stardew Valley Expanded/ ← manifest.json: UniqueID=FlashShifter.SVE-FTM
```

**Scanner logic:**
```
1. For each item in Mods/:
2. If it's a directory AND has manifest.json → parse normally
3. If it's a directory AND NO manifest.json → check one level deeper
4. For each subdirectory → if it has manifest.json → parse as nested mod
5. Nested mod's folderName = "parent/sub" (e.g. "Stardew Valley Expanded/[CP] Stardew Valley Expanded")
```

Don't recurse more than one level. SVE is the only known mod with this structure.
