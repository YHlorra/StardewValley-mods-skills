# Nexus Mods Download — 4 UI Paths

Nexus Mods mixes old and new UI. There are **4 distinct download entry paths**.
All converge at `?tab=files&file_id=XXX` → `mod-file-download` → "Slow download".

```
路径 A (旧UI弹窗)  ─┐
路径 B (直接跳转)  ─┤
路径 C (download-modal) ─┼──→ ?tab=files&file_id=XXX ──→ mod-file-download ──→ 浏览器下载
路径 D (files tab)  ─┘                                    shadow DOM "Slow download"
```

## How to Identify Which Path a Mod Uses

**Decision tree** — run these checks when you first encounter a mod:

```
1. Open mod page: https://www.nexusmods.com/stardewvalley/mods/{modId}

2. Check for download-modal Web Component:
   document.querySelector('download-modal') !== null
   → YES: Path C (new UI, partially automated)
   → NO: Continue

3. Look for Manual entry:
   document.querySelector('#action-manual a')  or  any visible <a> with text "Manual"
   → Click it, wait 3s

4. What happened?
   a) Magnific Popup (.mfp-content) appeared with "Download" link → Path A
   b) Browser navigated to ?tab=files&file_id=XXX              → Path B
   c) Browser navigated to ?tab=files (listing, no file_id)    → Path D
```

---

## Path A — Old UI Popup ✅ Fully Automated

**Signature:** Click "Manual" → Magnific Popup `.mfp-content` with Download link.

**DOM flow:**
```
1. Click入口: document.querySelector('#action-manual a') 或 含"Manual"的可见<a>
2. Wait 3s → .mfp-content appears
3. 在弹窗中: .mfp-content a with textContent === 'Download' → click
4. Wait 3s → browser navigates to ?tab=files&file_id=XXX
5. mod-file-download.shadowRoot.querySelector('button') → click "Slow download"
```

**Selectors (priority order):**
| Step | Selector | Note |
|------|----------|------|
| Entry | `#action-manual a` | Primary |
| Entry fallback | `a` with `textContent.includes('Manual') && offsetParent !== null` | Visible only |
| Popup download | `.mfp-content a` with `textContent === 'Download'` | Exact match |
| Slow download | `mod-file-download` shadow `button` | First button in shadow |

**Known mods:** Farm Type Manager, Yet Another Fishing Mod, Generic Mod Config Menu, Portraiture, Passable Crops

---

## Path B — Direct Jump ✅ Fully Automated

**Signature:** Click "Manual" → no popup → browser directly on `?tab=files&file_id=XXX`.

**Detection logic — after clicking Manual:**
```js
// Popup "Download" not found inside .mfp-content
// THEN check:
if (location.href.includes('file_id') && document.querySelector('mod-file-download')) {
  // Path B: already on the file page, skip popup step
}
```

**This is the critical differentiator from Path A:**
- Path A: popup "Download" IS found → click it → navigate to file_id
- Path B: popup "Download" NOT found → already on file_id page

**Known mods:** Lookup Anything, Pony Weight Loss Program, SkullCavernElevator

---

## Path C — download-modal (New UI) ⚠️ Partially Automated

**Signature:** Mod page has `<download-modal>` Web Component. All interaction buttons in shadow DOM.

**DOM flow (theoretical — step 1-2 clicks don't work):**
```
1. download-modal.shadowRoot button[text='Manual'] → click (❌ 无效)
2. download-modal.shadowRoot button[text='Manual download'] → click (❌ 无效)
3. .mfp-content a[text='Download'] → click (✅ 有效)
4. mod-file-download.shadowRoot button → click (✅ 有效)
```

**KNOWN ISSUE:** Steps 1-2 use `download-modal` Web Component buttons. `.click()` and `dispatchEvent(MouseEvent)` do NOT work — Nexus framework listens at a higher level, not at DOM. This is a React/Vue-level event system.

**Workaround:** Steps 1-2 must be done manually. Once the "Download mod file" popup appears, the remaining steps (popup Download click + Slow download) can be automated.

**Known mods:** Content Patcher

---

## Path D — Files Tab Listing ✅ Fully Automated

**Signature:** Click "Manual" → browser navigates to `?tab=files` (file listing, no `file_id`). Multiple "Manual download" links — need to pick the right file.

**Full flow:**
```
1. Mod page → click "Manual"
2. Browser navigates to ?tab=files (file LIST, not single file)
3. Find all "Manual download" <a> links
4. For each link, get file name from DT sibling
5. Filter out farm/wallpaper/translation/grampleton
6. Click first remaining link
7. ModRequirementsPopUp appears
8. Click "Download" in .mfp-content
9. → ?tab=files&file_id=XXX → Slow download
```

### DT File Matching Algorithm

This is the key technique for Path D. DOM structure:
```
DT (file name) → DD (contains download link) → UL → LI → A.btn (Manual download)
```

**Walking from a "Manual download" link to its file name:**
```js
// From the <a> link:
var el = link;
while (el && el.tagName !== 'DD') el = el.parentElement;  // walk up to DD
var dt = el ? el.previousElementSibling : null;            // get previous sibling
while (dt && dt.tagName !== 'DT') dt = dt.previousElementSibling;  // ensure it's DT
var fileName = dt ? dt.textContent.trim() : '';            // read file name
```

**Filter rules (skip these):**
- `farm` — farm map variants (e.g. Immersive Farm 2)
- `wallpaper` — wallpaper packs
- `translation` — language translations
- `grampleton` — Grampleton Fields optional addon

**Known mods:** Stardew Valley Expanded (multi-file large mod)

---

## Converged Final Steps (All Paths)

After reaching `?tab=files&file_id=XXX`:

### mod-file-download Web Component

This IS accessible — shadow DOM is open:
```js
var el = document.querySelector('mod-file-download');
var btn = el.shadowRoot.querySelector('button');  // First button = "Slow download"
btn.click();
```

Two buttons exist: "Slow download" (first) and "Fast download - free trial" (second). Always click the first.

### slow-download-prompt — Empty Shell

**Confirmed by real testing:** `slow-download-prompt` is an empty Web Component. Its shadow DOM contains only `<div>` + Tailwind CSS — **zero buttons**. After clicking "Slow download", the browser starts downloading immediately. No need to wait for or interact with this component.

---

## Web Component Interaction Reference

| Component | Shadow DOM | .click() Works | Notes |
|-----------|-----------|----------------|-------|
| `mod-file-download` | Yes, open | ✅ Yes | `el.shadowRoot.querySelector('button')` |
| `download-modal` | Yes | ❌ No | Framework-level listeners, must click manually |
| `slow-download-prompt` | Yes, open | N/A | Empty shell, no buttons at all |

## OpenCLI Command Patterns

```bash
# Navigate
opencli browser open "https://www.nexusmods.com/stardewvalley/mods/<modId>"

# Execute JS (keep under ~600 chars, use single quotes)
opencli browser eval '<javascript-code>'

# Wait
opencli browser wait time 3
```

**Critical constraints:**
- `opencli browser eval` JS goes through cmd.exe — double quotes cause escaping issues. Use single quotes inside JS strings.
- JS code > ~600 characters gets truncated by cmd.exe. Split complex logic into multiple `eval` calls.
- After browser download starts, sometimes browser navigates to `about:blank`. This is normal — the download proceeds regardless.
- When passing URLs with `&` to `opencli browser open`, bash interprets the `&` first. Workaround: `opencli browser eval "window.location.href = '...'"`

## Mod Page → Download Flow (End to End)

```
opencli browser open "https://www.nexusmods.com/stardewvalley/mods/{modId}"
  │
  ├─ opencli browser eval "check-for-download-modal"      → Path C detection
  ├─ opencli browser eval "click-manual-entry"             → Path A/B/D entry
  ├─ opencli browser eval "check-for-popup-download"       → Path A/B branch
  │   ├─ Found → opencli browser eval "click-popup-download" → Path A
  │   └─ Not found → check location.href
  │       ├─ has file_id → Path B (already there)
  │       └─ has ?tab=files → Path D (file selection)
  │           ├─ opencli browser eval "DT-based-file-match"
  │           └─ opencli browser eval "click-popup-download"
  │
  └─ opencli browser eval "click-slow-download"
  └─ Poll filesystem for new .zip in downloads dir (~/Downloads or your configured download directory)
```
