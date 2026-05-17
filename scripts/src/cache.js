const fs = require('fs');
const path = require('path');

function loadCache(cachePath) {
  try {
    if (!fs.existsSync(cachePath)) return null;
    const raw = fs.readFileSync(cachePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveCache(cachePath, data) {
  const dir = path.dirname(cachePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(cachePath, JSON.stringify(data, null, 2), 'utf-8');
}

function diff(oldMods, currentMods) {
  const oldMap = new Map();
  for (const m of oldMods) {
    if (m.id) oldMap.set(m.id, m);
  }

  const curMap = new Map();
  for (const m of currentMods) {
    if (m.id) curMap.set(m.id, m);
  }

  const result = { new: [], updated: [], removed: [] };

  for (const [id, mod] of curMap) {
    if (!oldMap.has(id)) {
      result.new.push(mod);
    } else if (oldMap.get(id).version !== mod.version) {
      result.updated.push(mod);
    }
  }

  for (const [id, mod] of oldMap) {
    if (!curMap.has(id)) {
      result.removed.push(mod);
    }
  }

  return result;
}

module.exports = { loadCache, saveCache, diff };
