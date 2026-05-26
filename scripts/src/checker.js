const semver = require('semver');
const { checkModUpdates: smapiCheckModUpdates } = require('./smapi');

/**
 * Compare local version against remote version.
 * @param {string} localVersion
 * @param {string} remoteVersion
 * @returns {'up-to-date' | 'update-available' | 'newer'}
 */
function compareVersions(localVersion, remoteVersion) {
  const localClean = semver.clean(localVersion) || localVersion;
  const remoteClean = semver.clean(remoteVersion) || remoteVersion;

  if (!semver.valid(localClean) || !semver.valid(remoteClean)) {
    const cmp = localClean.localeCompare(remoteClean);
    if (cmp === 0) return 'up-to-date';
    return cmp < 0 ? 'update-available' : 'newer';
  }

  if (semver.eq(localClean, remoteClean)) return 'up-to-date';
  if (semver.lt(localClean, remoteClean)) return 'update-available';
  return 'newer';
}

/**
 * Check all mods for updates via SMAPI.
 * @param {Array} mods - Array of mod objects with {id, name, version, update_keys}
 * @param {{gamePath: string}} options
 * @returns {Promise<Array>}
 */
async function checkModUpdates(mods, options = {}) {
  const gamePath = options.gamePath || options.modPath;
  const smapiResult = await smapiCheckModUpdates(gamePath);

  const results = [];

  for (const mod of mods) {
    const result = {
      id: mod.id,
      name: mod.name,
      local_version: mod.version,
      update_status: 'up-to-date',
      remote_version: null,
      download_url: null,
      source_type: null,
      source_key: null,
    };

    const smapiUpdate = smapiResult.updates.find(
      (u) => u.name.toLowerCase() === mod.name.toLowerCase()
    );

    if (smapiUpdate) {
      result.update_status = compareVersions(mod.version, smapiUpdate.remoteVersion);
      result.remote_version = smapiUpdate.remoteVersion;
      result.download_url = smapiUpdate.url;
      result.source_type = 'smapi';
    }

    results.push(result);
  }

  return results;
}

module.exports = {
  compareVersions,
  checkModUpdates,
};
