const semver = require('semver');
const { detectGitHubSource, fetchLatestRelease } = require('./github');
const { detectNexusSource, fetchNexusPage } = require('./nexus');

/**
 * Compare local version against remote version.
 * @param {string} localVersion
 * @param {string} remoteVersion
 * @returns {'up-to-date' | 'update-available' | 'newer'}
 */
function compareVersions(localVersion, remoteVersion) {
  // Clean versions (strip 'v' prefix)
  const localClean = semver.clean(localVersion) || localVersion;
  const remoteClean = semver.clean(remoteVersion) || remoteVersion;

  // Fallback to string comparison if not valid semver
  if (!semver.valid(localClean) || !semver.valid(remoteClean)) {
    const cmp = localClean.localeCompare(remoteClean);
    if (cmp === 0) return 'up-to-date';
    return cmp < 0 ? 'update-available' : 'newer';
  }

  if (semver.eq(localClean, remoteClean)) {
    return 'up-to-date';
  }
  if (semver.lt(localClean, remoteClean)) {
    return 'update-available';
  }
  return 'newer';
}

/**
 * Check all mods for updates.
 * @param {Array} mods - Array of mod objects with {id, name, version, update_keys}
 * @returns {Promise<Array>}
 */
async function checkModUpdates(mods) {
  const results = [];

  for (const mod of mods) {
    const result = {
      id: mod.id,
      name: mod.name,
      local_version: mod.version,
      update_status: 'unsupported',
      remote_version: null,
      download_url: null,
      source_type: null,
      source_key: null,
    };

    // Detect GitHub source
    const githubSource = detectGitHubSource(mod.update_keys || []);
    if (githubSource) {
      result.source_type = 'github';
      result.source_key = githubSource.sourceKey;

      // Fetch latest release
      const release = await fetchLatestRelease(githubSource.owner, githubSource.repo);
      if (!release) {
        result.update_status = 'no-release';
        results.push(result);
        continue;
      }

      result.remote_version = release.tag_name;

      // Compare versions (strip 'v' prefix from tag_name)
      const remoteVersion = release.tag_name.startsWith('v')
        ? release.tag_name.slice(1)
        : release.tag_name;

      result.update_status = compareVersions(mod.version, remoteVersion);
      result.download_url = release.html_url;

      results.push(result);
      continue;
    }

    // Detect Nexus source
    const nexusSource = detectNexusSource(mod.update_keys || []);
    if (!nexusSource) {
      results.push(result);
      continue;
    }

    result.source_type = 'nexus';
    result.source_key = nexusSource.sourceKey;

    // Fetch Nexus mod page and extract version via OpenCLI browser
    try {
      const pageData = await fetchNexusPage(nexusSource.id);
      const remoteVersion = pageData.version;

      if (remoteVersion) {
        result.remote_version = remoteVersion;
        result.update_status = compareVersions(mod.version, remoteVersion);
      } else {
        result.update_status = 'parse-error';
      }
      result.download_url = pageData.downloadUrl;
    } catch (e) {
      result.update_status = 'fetch-error';
    }

    results.push(result);
  }

  return results;
}

module.exports = {
  compareVersions,
  checkModUpdates,
};