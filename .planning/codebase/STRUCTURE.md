# Codebase Structure

**Analysis Date:** 2026-05-17

## Directory Layout

```
StardewValley-mods-skills/
├── .claude/                 # Claude Code project configuration
├── .git/                    # Git repository data
├── .omc/                    # OMC plugin configuration
├── .sisyphus/               # Sisyphus workflow state
├── .gitignore               # Git ignore rules
├── agents/
│   └── interface.yaml       # Agent capability definition
├── LICENSE                  # MIT license
├── README.md                # Project documentation (bilingual EN/ZH)
├── references/              # Skill reference documentation (8 files)
│   ├── init.md              # 9-step initialization checklist
│   ├── smapi.md             # SMAPI technical reference
│   ├── nexus-ui-paths.md    # 4 download UI path decision tree
│   ├── install-new-mod.md   # Fresh install workflow from Nexus ID
│   ├── manifest-parsing.md  # SMAPI manifest.json parsing guide
│   ├── real-mods-reference.md  # Real mod examples per UI path
│   ├── mod-id-lookup.md     # 260+ mod Nexus ID lookup table
│   └── error-recovery.md    # Battle-tested error patterns & fixes
├── scripts/
│   ├── .env.example         # Environment variable template
│   ├── .gitignore           # Ignores node_modules, .env
│   ├── package.json         # npm config (name: stardew-mod-kit)
│   ├── package-lock.json    # Dependency lock file
│   ├── bin/
│   │   └── cli.js           # CLI entry point (397 lines)
│   └── src/                 # Core logic (14 modules)
│       ├── scanner.js       # Mod directory discovery (92 lines)
│       ├── detector.js      # Game/SMAPI path detection (85 lines)
│       ├── checker.js       # Version comparison (115 lines)
│       ├── downloader.js    # Multi-source download (557 lines)
│       ├── updater.js       # Update pipeline orchestration (229 lines)
│       ├── rollback.js      # Git-based rollback (164 lines)
│       ├── smapi.js         # SMAPI lifecycle management (378 lines)
│       ├── github.js        # GitHub API integration (169 lines)
│       ├── nexus.js         # Nexus API helpers (68 lines)
│       ├── opencli.js       # OpenCLI browser automation wrapper (178 lines)
│       ├── scraper.js       # Nexus page text scraping (54 lines)
│       ├── manifest.js      # Mod manifest parsing (60 lines)
│       ├── output.js        # Scan output formatting (61 lines)
│       └── output-check.js  # Check output formatting (90 lines)
├── SKILL.md                 # Claude Code skill definition
└── nul                      # Windows NUL device marker
```

## Directory Purposes

**`scripts/`:**
- Purpose: All executable code lives here — a self-contained Node.js CLI project
- Contains: `package.json`, `.env.example`, `bin/cli.js`, 14 source modules in `src/`
- Key files:
  - `scripts/package.json` — Name `stardew-mod-kit`, depends on `dotenv` ^17.4.2 and `semver` ^7.7.4
  - `scripts/.env.example` — Template for `STARDEW_MOD_KIT_DOWNLOAD_DIR`
  - `scripts/bin/cli.js` — Entry point: arg parsing, subcommand dispatch, output rendering

**`scripts/src/`:**
- Purpose: All core logic, organized by concern into single-responsibility modules
- Contains: 14 CommonJS modules (`.js`), no subdirectories — flat structure
- Key patterns: Functions exported via `module.exports = { ... }`, synchronous `require()`, no ES modules

**`references/`:**
- Purpose: Reference documentation consumed by the Claude Code skill (not by CLI code)
- Contains: 8 Markdown files covering initialization, technical references, mod data, error recovery
- How they're used: Claude loads relevant reference(s) based on the task — `init.md` for setup, `nexus-ui-paths.md` for download automation, `error-recovery.md` for troubleshooting

**`agents/`:**
- Purpose: Agent interface definition for agent orchestration systems
- Contains: Single `interface.yaml` with triggers, capabilities, output format, and examples
- How it's used: Declarative metadata for tool/agent routing systems

## Key File Locations

**Entry Points:**
- `scripts/bin/cli.js` — Primary CLI entry point for all commands (scan, check, update, rollback, setup-smapi)
- `SKILL.md` — Claude Code skill entry point (triggers on natural language phrases, invokes the CLI)

**Configuration:**
- `scripts/package.json` — npm dependencies, CLI bin name, test/scan scripts
- `scripts/.env.example` — Environment template (user copies to `scripts/.env`)
- `agents/interface.yaml` — Agent capability metadata

**Core Logic:**
- `scripts/src/scanner.js` — Mod directory discovery
- `scripts/src/detector.js` — Game path detection
- `scripts/src/manifest.js` — Manifest parsing with sanitization
- `scripts/src/checker.js` — Version comparison orchestrator
- `scripts/src/github.js` — GitHub source detection + release fetching
- `scripts/src/nexus.js` — Nexus source detection + page scraping
- `scripts/src/opencli.js` — OpenCLI browser command wrapper
- `scripts/src/scraper.js` — Version/URL text extraction
- `scripts/src/downloader.js` — Download management (the largest module)
- `scripts/src/updater.js` — Update pipeline operations
- `scripts/src/rollback.js` — Git-based rollback operations
- `scripts/src/smapi.js` — SMAPI lifecycle manager

**Testing:**
- `scripts/package.json` — `npm test` runs two manifest test files from `test/fixtures/mods/`
- Tests are inline scripts (not a test framework) — manually invoked Node assertions

**Documentation:**
- `README.md` — Bilingual project documentation (ZH/EN)
- `references/*.md` — 8 skill reference docs

## Naming Conventions

**Files:**
- `kebab-case.js` for all source modules: `scanner.js`, `output-check.js`, `opencli.js`
- `lowercase.md` for reference docs: `init.md`, `smapi.md`
- `cli.js` for the entry point (not `cli.js` is already kebab-like)

**Directories:**
- Lowercase single-word names: `src/`, `bin/`, `references/`, `agents/`

## Where to Add New Code

**New Feature:**
- Command handler: Create `scripts/src/commands/<command-name>.js` (preferred over adding inline logic to `cli.js`)
- Core module: Add a new file in `scripts/src/` with a single exported function
- Reference doc: Add to `references/` following existing Markdown style

**New Component/Module:**
- Implementation: `scripts/src/<module-name>.js`
- Export via `module.exports = { ... }`
- Follow the existing pattern: `require()` references to other modules, `const`/function declarations, JSDoc comments on exported functions

**Utilities:**
- Shared helpers: If code is used by 2+ modules, extract to a new `scripts/src/` module
- If related to multi-source download: consider splitting `downloader.js` as noted in ARCHITECTURE.md anti-patterns

**Tests:**
- Test scripts: `scripts/test/fixtures/mods/<mod-name>/manifest.test.js`
- Test framework: Not yet established — use inline Node assertions matching the existing pattern

## Special Directories

**`.stardew-mod-kit/cache/`:**
- Purpose: GitHub API response cache (created at runtime, not committed)
- Generated: Yes — created by `github.js` and `smapi.js` on first fetch
- Committed: No — excluded by `scripts/.gitignore`

**`.claude/`:**
- Purpose: Claude Code project-level configuration and skills
- Generated: No — manually configured
- Committed: Yes

**`.omc/`:**
- Purpose: OMC plugin runtime configuration
- Generated: Partially (runtime creates state, config is committed)
- Committed: Config yes, runtime state no

---

*Structure analysis: 2026-05-17*
