const { spawn } = require('child_process');

/**
 * Extract version from page text content.
 * Looks for "Version\nX.Y.Z" pattern in Nexus mod pages.
 * @param {string} pageText - Page text content
 * @returns {string|null}
 */
function extractVersionFromText(pageText) {
  if (!pageText) return null;

  // Match "Version\nX.Y.Z" pattern
  const match = pageText.match(/Version\s*\n?\s*([0-9]+\.[0-9]+\.[0-9]+)/);
  if (match) return match[1];

  // Fallback: find standalone version number near "Version" or "Last updated"
  const lines = pageText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === 'Version' && lines[i + 1]) {
      const v = lines[i + 1].trim().match(/^([0-9]+\.[0-9]+\.[0-9]+)/);
      if (v) return v[1];
    }
  }

  return null;
}

/**
 * Extract download URL from page.
 * @param {string} pageText - Page text content
 * @returns {string|null}
 */
function extractDownloadUrl(pageText) {
  if (!pageText) return null;

  // Try to find download link patterns
  const downloadPatterns = [
    /https:\/\/www\.nexusmods\.com\/stardewvalley\/mods\/[^\s"'<>]+\.zip/i,
    /https:\/\/www\.nexusmods\.com\/Core\/Scripts\/Download\/[^\s"'<>]+/i,
  ];

  for (const pattern of downloadPatterns) {
    const match = pageText.match(pattern);
    if (match) return match[0];
  }

  return null;
}

module.exports = {
  extractVersionFromText,
  extractDownloadUrl,
};
