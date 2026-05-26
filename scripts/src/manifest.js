const fs = require('fs');
const path = require('path');

/**
 * Read a JSON file, stripping UTF-8 BOM before parsing.
 * @param {string} filePath
 * @returns {object}
 */
/**
 * Strip JS-style comments and trailing commas to make "JSON with comments"
 * (common in SMAPI manifests) parseable by JSON.parse.
 */
function sanitizeJson(text) {
  return text
    .replace(/^\uFEFF/, '')
    // Normalize CRLF to LF
    .replace(/\r/g, '')
    // Remove single-line comments (only at line start, not // inside URLs)
    .replace(/^\s*\/\/.*$/gm, '')
    // Remove multi-line comments (non-greedy)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // Remove trailing commas before ] or }
    .replace(/,(\s*[}\]])/g, '$1');
}

function readJsonFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(sanitizeJson(content));
}

/**
 * Parse a manifest.json file.
 * @param {string} manifestPath
 * @returns {{id, name, version, update_keys, path, folderName}|{error: string}}
 */
function parseManifest(manifestPath) {
  try {
    const data = readJsonFile(manifestPath);
    // Support both camelCase (our format) and PascalCase (SMAPI standard)
    const id = data.id || data.UniqueID;
    const name = data.name || data.Name;
    const version = data.version || data.Version;
    const update_keys = data.update_keys || data.UpdateKeys || [];
    const description = data.description || data.Description || '';
    if (!id || !name) {
      return { error: 'manifest.json missing required fields (id, name)' };
    }
    return {
      id,
      name,
      version: version || 'unknown',
      update_keys,
      description,
      path: manifestPath,
      folderName: path.dirname(manifestPath).split(path.sep).pop(),
    };
  } catch (e) {
    return { error: 'malformed manifest.json' };
  }
}

module.exports = { readJsonFile, parseManifest };