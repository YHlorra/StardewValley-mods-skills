const { openPage, evalInPage, waitForPage } = require('./opencli');

/**
 * Nexus source detection pattern
 * Only matches exact 'Nexus:数字ID' format
 */
const NEXUS_PATTERN = /^Nexus:(\d+)$/i;

/**
 * Detect Nexus source from update_keys array.
 * @param {string[]} updateKeys - Array of update keys from manifest.json
 * @returns {{id: string, sourceKey: string} | null}
 */
function detectNexusSource(updateKeys) {
  if (!updateKeys || !Array.isArray(updateKeys) || updateKeys.length === 0) {
    return null;
  }

  for (const key of updateKeys) {
    const match = key.match(NEXUS_PATTERN);
    if (match) {
      return {
        id: match[1],
        sourceKey: key,
      };
    }
  }

  return null;
}

/**
 * Fetch Nexus mod page content via OpenCLI browser.
 * Requires Chrome Extension (Browser Bridge) to be connected.
 * @param {string} modId - Nexus mod ID
 * @returns {Promise<{version: string|null, downloadUrl: string|null}>}
 */
async function fetchNexusPage(modId) {
  const url = `https://www.nexusmods.com/stardewvalley/mods/${modId}`;

  // Open the page
  await openPage(url);

  // Wait for content to render (Nexus uses JS rendering)
  await waitForPage(8);

  // Get page text content (Nexus renders version info in JS)
  const pageText = await evalInPage('document.body.innerText');

  // Import scraper functions
  const { extractVersionFromText, extractDownloadUrl } = require('./scraper');

  // Extract version from text content
  const version = extractVersionFromText(pageText);
  const downloadUrl = extractDownloadUrl(pageText);

  return {
    version,
    downloadUrl,
  };
}

module.exports = {
  NEXUS_PATTERN,
  detectNexusSource,
  fetchNexusPage,
};
