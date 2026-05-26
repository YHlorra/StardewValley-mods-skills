const fs = require('fs');
const path = require('path');
const { parseManifest } = require('./manifest');
const { loadCache, saveCache, diff } = require('./cache');

/**
 * Scan a mods directory for all valid mod folders.
 * @param {string} modsDir
 * @param {{ useCache?: boolean, cachePath?: string }} [options]
 * @returns {{scanned_at: string, mods_dir: string, mods: Array, skipped: Array, diff?: {new: Array, updated: Array, removed: Array}}}
 */
function scanMods(modsDir, options = {}) {
  const cachePath = options.cachePath || path.join(__dirname, '..', 'mods.json');
  const useCache = options.useCache !== false;

  const result = {
    scanned_at: new Date().toISOString(),
    mods_dir: modsDir,
    mods: [],
    skipped: [],
  };

  // Load old cache before scanning (for diff computation)
  let oldMods = [];
  if (useCache) {
    const oldCache = loadCache(cachePath);
    oldMods = oldCache ? oldCache.mods : [];
  }

  if (!fs.existsSync(modsDir)) {
    if (useCache) {
      result.diff = diff(oldMods, []);
      saveCache(cachePath, result);
    }
    return result;
  }

  let items;
  try {
    items = fs.readdirSync(modsDir);
  } catch (e) {
    return result;
  }

  for (const item of items) {
    const fullPath = path.join(modsDir, item);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (e) {
      continue;
    }

    if (!stat.isDirectory()) continue;

    const manifestPath = path.join(fullPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      // Check one level deeper: some mods (e.g. SVE) are collections with
      // sub-directories that each have their own manifest.json.
      let foundNested = false;
      try {
        const subs = fs.readdirSync(fullPath);
        for (const sub of subs) {
          const subFullPath = path.join(fullPath, sub);
          const subManifest = path.join(subFullPath, 'manifest.json');
          if (fs.statSync(subFullPath).isDirectory() && fs.existsSync(subManifest)) {
            const mod = parseManifest(subManifest);
            if (!mod.error) {
              result.mods.push({
                id: mod.id,
                name: mod.name,
                version: mod.version,
                description: mod.description,
                update_keys: mod.update_keys,
                path: subFullPath,
                folderName: item + '/' + sub,
              });
              foundNested = true;
            } else {
              result.skipped.push({ name: item + '/' + sub, reason: mod.error });
            }
          }
        }
      } catch (e) { /* ignore readdir errors */ }
      if (!foundNested) {
        result.skipped.push({ name: item, reason: 'no manifest.json' });
      }
      continue;
    }

    const mod = parseManifest(manifestPath);
    if (mod.error) {
      result.skipped.push({ name: item, reason: mod.error });
    } else {
      result.mods.push({
        id: mod.id,
        name: mod.name,
        version: mod.version,
        description: mod.description,
        update_keys: mod.update_keys,
        path: fullPath,
        folderName: item,
      });
    }
  }

  if (useCache) {
    result.diff = diff(oldMods, result.mods);
    saveCache(cachePath, result);
  }

  return result;
}

module.exports = { scanMods };