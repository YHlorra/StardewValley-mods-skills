const fs = require('fs');
const path = require('path');
const os = require('os');
const {
  openPage,
  clickElement,
  waitForSelector,
  waitForPage,
  getUrl,
  evalInPage,
} = require('./opencli');

/**
 * Extract download link from GitHub release.
 * Finds zip/tar.gz asset or falls back to zipball_url.
 * @param {Object} release - GitHub release object with assets array
 * @returns {{filename: string, url: string}}
 */
function extractDownloadLink(release) {
  // Find zip or tar.gz asset
  const asset = release.assets?.find(
    (a) => a.name.endsWith('.zip') || a.name.endsWith('.tar.gz')
  );

  if (asset) {
    return {
      filename: asset.name,
      url: asset.browser_download_url,
    };
  }

  // Fall back to zipball_url
  return {
    filename: 'source.zip',
    url: release.zipball_url,
  };
}

/**
 * Download mod file from GitHub release.
 * Downloads to temp file first, returns path.
 * @param {Object} mod - Mod object
 * @param {Object} release - GitHub release object
 * @param {string} targetPath - Target directory for downloaded file
 * @returns {Promise<string>} Path to downloaded file
 */
async function downloadMod(mod, release, targetPath) {
  const { url, filename } = extractDownloadLink(release);

  // Create temp file path
  const tmpPath = path.join(os.tmpdir(), `stardew-mod-kit-${Date.now()}.zip`);

  // Download using built-in fetch
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  }

  // Write to temp file
  const fileData = await response.arrayBuffer();
  fs.writeFileSync(tmpPath, Buffer.from(fileData));

  return tmpPath;
}

// ── Filesystem helpers (local polling, not OpenCLI) ──────────────

/**
 * Node.js setTimeout wrapper for filesystem polling.
 * NOT related to OpenCLI wait commands.
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Get all .zip files in a directory, sorted by mtime descending.
 * @param {string} dir - Directory path
 * @returns {{name: string, path: string, stat: fs.Stats}[]}
 */
function getZipFiles(dir) {
  try {
    return fs
      .readdirSync(dir)
      .filter((name) => name.endsWith('.zip'))
      .map((name) => {
        const filePath = path.join(dir, name);
        return { name, path: filePath, stat: fs.statSync(filePath) };
      })
      .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
  } catch (e) {
    return [];
  }
}

/**
 * Check if a .crdownload file exists for a given zip file.
 * @param {string} dir - Directory path
 * @param {string} baseName - Zip file name (e.g., 'mod.zip')
 * @returns {boolean}
 */
function hasCrdownload(dir, baseName) {
  try {
    const prefix = baseName.replace('.zip', '');
    return fs
      .readdirSync(dir)
      .some((name) => name.endsWith('.crdownload') && name.startsWith(prefix));
  } catch (e) {
    return false;
  }
}

/**
 * Wait for a new .zip download to complete by polling the Downloads directory.
 * Uses Node.js setTimeout — not related to OpenCLI wait commands.
 * @param {string} downloadsDir - Directory to poll
 * @param {Set<string>} beforeSet - Set of filenames to ignore (existing before download started)
 * @param {number} timeoutMs - Maximum time to wait (default 120000)
 * @param {number} intervalMs - Polling interval (default 1000)
 * @returns {Promise<string>} Path to the completed download
 */
async function waitForDownloadComplete(
  downloadsDir,
  beforeSet = new Set(),
  timeoutMs = 120000,
  intervalMs = 1000
) {
  const envTimeout = process.env.STARDEW_MOD_KIT_DOWNLOAD_TIMEOUT;
  if (envTimeout) {
    timeoutMs = parseInt(envTimeout, 10);
  }

  const startTime = Date.now();
  let lastSize = null;
  let stabilityCount = 0;
  let candidate = null;

  while (true) {
    const elapsed = Date.now() - startTime;
    if (elapsed >= timeoutMs) {
      throw new Error('Download did not complete within timeout');
    }

    const zipFiles = getZipFiles(downloadsDir);
    const newFiles = zipFiles.filter((f) => !beforeSet.has(f.name));

    if (newFiles.length === 0) {
      await sleep(intervalMs);
      continue;
    }

    // Take the newest candidate
    const currentCandidate = newFiles[0];

    // Check for .crdownload partial download
    if (hasCrdownload(downloadsDir, currentCandidate.name)) {
      stabilityCount = 0;
      lastSize = null;
      candidate = currentCandidate;
      await sleep(intervalMs);
      continue;
    }

    // Check size stability
    if (candidate && candidate.name === currentCandidate.name) {
      if (currentCandidate.stat.size === lastSize) {
        stabilityCount++;
        if (stabilityCount >= 3) {
          return currentCandidate.path;
        }
      } else {
        stabilityCount = 1;
        lastSize = currentCandidate.stat.size;
      }
    } else {
      // New candidate discovered
      candidate = currentCandidate;
      lastSize = currentCandidate.stat.size;
      stabilityCount = 1;
    }

    await sleep(intervalMs);
  }
}

// ── Eval helpers for shadow DOM (see src/opencli.js for rationale) ─

/**
 * Click "Slow download" in <mod-file-download> shadow DOM.
 *
 * SHADOW DOM EXCEPTION: OpenCLI structured commands cannot penetrate
 * shadowRoot. This is the only way to click the download button.
 */
function SHADOW_clickSlowDownload() {
  return evalInPage(`
    (() => {
      var el = document.querySelector('mod-file-download');
      if (el && el.shadowRoot) {
        var btn = el.shadowRoot.querySelector('button');
        if (btn) { btn.click(); return 'clicked'; }
      }
      return 'not-found';
    })()
  `);
}

/**
 * Click "Manual" in <download-modal> shadow DOM (new UI step 1).
 *
 * SHADOW DOM EXCEPTION: download-modal is a Web Component.
 */
function SHADOW_clickManualInModal() {
  return evalInPage(`
    (() => {
      var modal = document.querySelector('download-modal');
      if (modal && modal.shadowRoot) {
        var btns = modal.shadowRoot.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
          if (btns[i].textContent.trim() === 'Manual') {
            btns[i].click(); return 'clicked';
          }
        }
      }
      return 'not-found';
    })()
  `);
}

/**
 * Click "Manual download" in <download-modal> shadow DOM (new UI step 2).
 *
 * SHADOW DOM EXCEPTION: download-modal is a Web Component.
 */
function SHADOW_clickManualDownload() {
  return evalInPage(`
    (() => {
      var modals = document.querySelectorAll('download-modal');
      for (var i = 0; i < modals.length; i++) {
        if (!modals[i].shadowRoot) continue;
        var btns = modals[i].shadowRoot.querySelectorAll('button');
        for (var j = 0; j < btns.length; j++) {
          if (btns[j].textContent.trim() === 'Manual download') {
            btns[j].click(); return 'clicked';
          }
        }
      }
      return 'not-found';
    })()
  `);
}

// ── Text-filtered eval helpers (light DOM, but structured commands ─
//    can't filter by textContent) ──────────────────────────────────

/**
 * Find and click the first visible <a> containing "Manual" in its text.
 *
 * TEXT-FILTER EXCEPTION: OpenCLI click only supports CSS selector or
 * numeric ref. It cannot filter by textContent. We need text matching
 * because Nexus pages have multiple "Manual" links.
 *
 * Returns 'clicked' or 'not-found'.
 */
function EVAL_clickManualLinkByText() {
  return evalInPage(`
    (() => {
      var links = Array.from(document.querySelectorAll('a'));
      for (var i = 0; i < links.length; i++) {
        if (/manual/i.test(links[i].textContent) && links[i].offsetParent) {
          links[i].click(); return 'clicked';
        }
      }
      return 'not-found';
    })()
  `);
}

/**
 * Click the "Download" link in .mfp-content popup (light DOM).
 *
 * TEXT-FILTER EXCEPTION: There may be multiple links in the popup.
 * We need the one whose textContent === 'Download'.
 */
function EVAL_clickPopupDownload() {
  return evalInPage(`
    (() => {
      var links = Array.from(document.querySelectorAll('.mfp-content a'));
      for (var i = 0; i < links.length; i++) {
        if (links[i].textContent.trim() === 'Download') {
          links[i].click(); return 'clicked';
        }
      }
      for (var i = 0; i < links.length; i++) {
        if (/download/i.test(links[i].textContent.trim())) {
          links[i].click(); return 'clicked-ci';
        }
      }
      if (links.length > 0) { links[0].click(); return 'clicked-first'; }
      return 'not-found';
    })()
  `);
}

/**
 * Check if we're already on a file download page.
 * Structured alternative: getUrl() + find --css "mod-file-download".
 * Using eval for efficiency (single round-trip).
 */
function EVAL_checkFilePage() {
  return evalInPage(`
    (() => {
      var onFile = document.location.href.indexOf('file_id') !== -1;
      var hasMFD = !!document.querySelector('mod-file-download');
      return 'file-page:' + onFile + ' mfd:' + hasMFD;
    })()
  `);
}

/**
 * Check if we're on a ?tab=files listing page (Path D).
 */
function EVAL_checkFilesTab() {
  return evalInPage(`
    (() => {
      var onTab = document.location.href.indexOf('?tab=files') !== -1;
      if (!onTab) return 'not-files-tab';
      var links = Array.from(document.querySelectorAll('a'));
      for (var i = 0; i < links.length; i++) {
        if (links[i].textContent.trim() === 'Manual download' && links[i].offsetParent) {
          return 'found:' + links[i].getAttribute('href');
        }
      }
      return 'no-manual-download';
    })()
  `);
}

/**
 * Path D: Click the correct "Manual download" link on the files listing page.
 * Skips farm/wallpaper/translation/grampleton by checking DT sibling element.
 *
 * COMPLEX DOM TRAVERSAL: OpenCLI structured commands cannot do the
 * DT-sibling lookup needed to filter files by name on the files tab.
 */
function EVAL_clickFilteredManualDownload() {
  return evalInPage(`
    (() => {
      var links = Array.from(document.querySelectorAll('a'));
      for (var i = 0; i < links.length; i++) {
        if (links[i].textContent.trim() !== 'Manual download' || !links[i].offsetParent) continue;
        var el = links[i]; while(el && el.tagName!=='DD') el=el.parentElement;
        var dt = el ? el.previousElementSibling : null;
        while(dt && dt.tagName!=='DT') dt=dt.previousElementSibling;
        var name = dt ? dt.textContent.trim() : '';
        if (/farm|wallpaper|translation|grampleton/i.test(name)) continue;
        links[i].click(); return 'clicked:' + name.substring(0,50);
      }
      links[0].click(); return 'fallback';
    })()
  `);
}

/**
 * Path D: Click "Download" in ModRequirementsPopUp.
 */
function EVAL_clickRequirementsPopupDownload() {
  return evalInPage(`
    (() => {
      var links = Array.from(document.querySelectorAll('.mfp-content a'));
      if (!links.length) links = Array.from(document.querySelectorAll('a'));
      for (var i = 0; i < links.length; i++) {
        if (links[i].textContent.trim() === 'Download' && links[i].offsetParent) {
          links[i].click(); return 'clicked';
        }
      }
      return 'not-found';
    })()
  `);
}

// ── Main download flow ───────────────────────────────────────────

/**
 * Download Nexus mod via OpenCLI browser.
 *
 * Uses a mix of structured commands (for light DOM interactions)
 * and eval (for shadow DOM / text-filtered / complex traversal).
 * See individual EVAL_ and SHADOW_ functions for justification.
 *
 * Supported UI paths (see nexus-ui-paths.md for details):
 *   Path A — Old popup (#action-manual a → .mfp-content "Download")
 *   Path B — Direct jump (same entry, no popup)
 *   Path C — download-modal Web Component (shadow DOM, manual steps)
 *   Path D — ?tab=files listing page (DT-based file selection)
 *
 * All paths converge: ?tab=files&file_id=XXX → mod-file-download → download
 *
 * @param {Object} mod - Mod object with {id, name, version}
 * @param {string} modId - Nexus mod ID
 * @param {string} [downloadsDir] - Download directory (env var or ~/Downland)
 * @returns {Promise<string>} Path to the completed .zip download
 */
async function downloadNexusMod(mod, modId, downloadsDir = process.env.STARDEW_MOD_KIT_DOWNLOAD_DIR || path.join(os.homedir(), 'Downland')) {
  const url = `https://www.nexusmods.com/stardewvalley/mods/${modId}`;
  const beforeSet = new Set(getZipFiles(downloadsDir).map((f) => f.name));

  // ── Step 1: Open mod page ──
  openPage(url);
  // Page uses JS rendering with unpredictable content (old vs new UI).
  // No single selector works for both — use hard wait for initial render.
  waitForPage(5);

  // ── Step 2: Find and click download entry point ──

  // Attempt 1: structured click on #action-manual a (light DOM, old UI)
  let manualResult = null;
  try {
    const clicked = clickElement('#action-manual a');
    if (clicked && clicked.clicked) {
      manualResult = 'old-ui:clicked manual';
    }
  } catch (_) {
    // selector_not_found — page may use new UI, fall through to eval
  }

  // Attempt 2: text-filtered search for "Manual" link (light DOM)
  if (!manualResult) {
    manualResult = EVAL_clickManualLinkByText();
  }

  // Attempt 3: shadow DOM download-modal → Manual (new UI)
  if (!manualResult || manualResult.includes('not-found')) {
    manualResult = SHADOW_clickManualInModal();
    if (manualResult && manualResult.includes('clicked')) {
      manualResult = 'new-ui:clicked Manual in download-modal';
    }
  }

  if (!manualResult || manualResult.includes('not-found')) {
    throw new Error('No download button found on mod page (tried old and new UI).');
  }

  console.log('Manual click: ' + (manualResult || 'no output'));

  // ── Step 3/4: Branch by UI path ──
  const isOldUI = typeof manualResult === 'string' && manualResult.startsWith('old-ui:');
  const isNewUI = typeof manualResult === 'string' && manualResult.startsWith('new-ui:');

  if (isOldUI) {
    // ── OLD UI PATH (A / B / D) ──
    // If we already clicked a files tab link (Path D entry), wait for page load
    if (manualResult.includes('files tab')) {
      waitForPage(5);
    }

    if (!manualResult.includes('files tab')) {
      waitForPage(3);

      // Click "Download" in .mfp-content popup
      const popupResult = EVAL_clickPopupDownload();
      console.log('Popup: ' + (popupResult || 'no output'));

      if (popupResult && popupResult.includes('not-found')) {
        // Path B: Some mods navigate directly to file page — check URL
        const filePageCheck = EVAL_checkFilePage();
        if (filePageCheck && filePageCheck.includes('mfd:true')) {
          console.log('Popup: skipped (direct navigation to file page)');
        } else {
          // Path D: files tab listing with multiple "Manual download" links
          const filesTabCheck = EVAL_checkFilesTab();
          if (filesTabCheck && filesTabCheck.startsWith('found:')) {
            // Click the correct file (skip farm/wallpaper/translation by DT sibling)
            const dlClick = EVAL_clickFilteredManualDownload();
            waitForPage(5);

            // Handle ModRequirementsPopUp
            const popupDownload = EVAL_clickRequirementsPopupDownload();
            console.log('Path D popup: ' + (popupDownload || 'no output'));
            if (popupDownload && popupDownload.includes('not-found')) {
              throw new Error('Download link not found in prerequisites popup (Path D).');
            }
            waitForPage(5);
          } else {
            throw new Error('Download link not found in prerequisites popup.');
          }
        }
      } else {
        waitForPage(3);
      }
    }

    // Click "Slow download" in <mod-file-download> shadow DOM
    let slowResult = SHADOW_clickSlowDownload();
    console.log('Download: ' + (slowResult || 'no output'));

    // Fallback: mod-file-download not found — page may have new UI on file page
    if (slowResult && slowResult.includes('not-found')) {
      // Try download-modal on the file page
      const newManualResult = SHADOW_clickManualInModal();
      console.log('New UI Manual click: ' + (newManualResult || 'no output'));
      if (newManualResult && newManualResult.includes('not-found')) {
        throw new Error('Manual button not found in download-modal.');
      }
      waitForPage(3);

      const newDlResult = SHADOW_clickManualDownload();
      console.log('New UI Manual download: ' + (newDlResult || 'no output'));
      if (newDlResult && newDlResult.includes('not-found')) {
        throw new Error('Manual download button not found in download-modal.');
      }
      waitForPage(4);

      // Now try mod-file-download again (should be present after modal flow)
      slowResult = SHADOW_clickSlowDownload();
      console.log('Download (after modal): ' + (slowResult || 'no output'));
      if (slowResult && slowResult.includes('not-found')) {
        throw new Error('Slow download button not found.');
      }
    }
  } else if (isNewUI) {
    // ── NEW UI PATH (C) ──
    waitForPage(3);

    // Click "Manual download" in expanded download-modal
    const newDlResult = SHADOW_clickManualDownload();
    console.log('New UI Manual download: ' + (newDlResult || 'no output'));
    if (newDlResult && newDlResult.includes('not-found')) {
      throw new Error('Manual download button not found in download-modal.');
    }
    waitForPage(4);

    // Click "Slow download" in mod-file-download shadow DOM
    const slowResult = SHADOW_clickSlowDownload();
    console.log('Download: ' + (slowResult || 'no output'));
    if (slowResult && slowResult.includes('not-found')) {
      throw new Error('Slow download button not found.');
    }
  }

  // Give browser a moment to initiate the download
  waitForPage(3);

  // ── Step 5: Poll filesystem for completed download ──
  const downloadedFile = await waitForDownloadComplete(downloadsDir, beforeSet);
  return downloadedFile;
}

module.exports = {
  extractDownloadLink,
  downloadMod,
  downloadNexusMod,
  getZipFiles,
  hasCrdownload,
  waitForDownloadComplete,
};
