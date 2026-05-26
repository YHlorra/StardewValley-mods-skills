const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const {
  openPage,
  findByText,
  clickRef,
  waitForPage,
  waitDownload,
  getPopupDependencies,
  clickPopupDownload,
  clickSlowDownload,
} = require('./opencli');

/**
 * Check if all required dependencies are already installed.
 * Compares dependency names from the Nexus requirements popup against
 * the locally installed mods cache (mods.json).
 * @param {{name: string, nexusId: string|null}[]} deps
 * @param {object[]} installedMods
 * @returns {{missing: object[], satisfied: object[]}}
 */
function compareDependencies(deps, installedMods) {
  const installedNames = installedMods.map(function(m) { return m.name.toLowerCase(); });
  const satisfied = [];
  const missing = [];

  deps.forEach(function(dep) {
    // Try exact match first, then fuzzy (some dep names differ between Nexus and manifest)
    const exactMatch = installedNames.indexOf(dep.name.toLowerCase()) !== -1;
    if (exactMatch) {
      satisfied.push(dep);
    } else {
      // Also check by Nexus ID
      const byId = dep.nexusId
        ? installedMods.some(function(m) {
            return (m.update_keys || []).some(function(k) {
              return k.toLowerCase().indexOf('nexus:' + dep.nexusId) !== -1;
            });
          })
        : false;
      if (byId) {
        satisfied.push(dep);
      } else {
        missing.push(dep);
      }
    }
  });

  return { satisfied, missing };
}

/**
 * Install a mod from Nexus by ID.
 * Orchestrates: open page → click Manual → check deps → download → extract.
 *
 * @param {string} modId - Nexus mod ID
 * @param {string} modsDir - Path to Stardew Valley Mods directory
 * @param {string} downloadsDir - Path to downloads directory
 * @returns {Promise<{success: boolean, name: string, version: string, zip: string, deps: object}>}
 */
async function installMod(modId, modsDir, downloadsDir) {
  const nexusUrl = 'https://www.nexusmods.com/stardewvalley/mods/' + modId;

  // Step 1: Open mod page
  console.log('Opening ' + nexusUrl + ' ...');
  openPage(nexusUrl);
  waitForPage(3);

  // Step 2: Detect UI path — check for download-modal (Path C)
  // For now, Path A/B/D via Manual button
  console.log('Detecting download path...');

  // Step 3: Click Manual to trigger requirements popup
  const manual = findByText('Manual', 3);
  if (!manual || !manual.entries || manual.entries.length === 0) {
    // Try "Manual download" on files tab
    console.log('No Manual button on main page, trying files tab...');
    openPage(nexusUrl + '?tab=files');
    waitForPage(4);
    const manualDl = findByText('Manual download', 3);
    if (!manualDl || !manualDl.entries || manualDl.entries.length === 0) {
      console.error('Cannot find download button.');
      return { success: false, name: null, version: null, zip: null, deps: { satisfied: [], missing: [] } };
    }
    const firstVisible = manualDl.entries.find(function(e) { return e.visible; });
    clickRef(firstVisible.ref);
  } else {
    const firstVisible = manual.entries.find(function(e) { return e.visible && e.role === 'link'; });
    if (!firstVisible) {
      console.error('Cannot find Manual button.');
      return { success: false, name: null, version: null, zip: null, deps: { satisfied: [], missing: [] } };
    }
    clickRef(firstVisible.ref);
  }
  waitForPage(4);

  // Step 4: Extract dependencies from popup
  const deps = getPopupDependencies();

  // Step 5: Compare against installed mods
  let installedMods = [];
  const cachePath = path.join(__dirname, '..', 'mods.json');
  try {
    if (fs.existsSync(cachePath)) {
      const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      installedMods = cache.mods || [];
    }
  } catch (_) {}

  const depResult = compareDependencies(deps, installedMods);

  if (depResult.missing.length > 0) {
    console.log('\nThis mod requires:');
    depResult.satisfied.forEach(function(d) { console.log('  \x1b[32m✓\x1b[0m ' + d.name + ' (installed)'); });
    depResult.missing.forEach(function(d) {
      console.log('  \x1b[31m✗\x1b[0m ' + d.name + (d.nexusId ? ' (Nexus:' + d.nexusId + ')' : ''));
    });
    console.log('\nInstall missing prerequisites first, or run with --skip-deps to ignore.\n');
    return { success: false, name: null, version: null, zip: null, deps: depResult };
  }

  console.log('Dependencies: ' + (depResult.satisfied.length || 0) + ' satisfied.');

  // Step 6: Click Download in popup to navigate to file page
  if (!clickPopupDownload()) {
    console.error('Cannot find Download button in popup.');
    return { success: false, name: null, version: null, zip: null, deps: depResult };
  }
  waitForPage(5);

  // Step 7: Click Slow download in shadow DOM
  console.log('Starting download...');
  clickSlowDownload();

  // Step 8: Wait for browser download
  const dl = waitDownload(120000);
  if (!dl || !dl.downloaded) {
    console.error('Download failed or timed out.');
    return { success: false, name: null, version: null, zip: null, deps: depResult };
  }

  const zipPath = dl.filename;
  console.log('Downloaded: ' + zipPath + ' (' + Math.round(dl.totalBytes / 1024) + ' KB)');

  // Step 9: Extract to Mods directory
  console.log('Extracting to ' + modsDir + '...');
  const extractCmd = 'powershell -Command "Expand-Archive -Path \'' + zipPath + '\' -DestinationPath \'' + modsDir + '\' -Force"';
  try {
    execSync(extractCmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    console.error('Extraction failed: ' + (e.stderr || e.message));
    return { success: false, name: null, version: null, zip: zipPath, deps: depResult };
  }

  console.log('Install complete.');
  return { success: true, name: null, version: null, zip: zipPath, deps: depResult };
}

module.exports = { installMod, compareDependencies };
