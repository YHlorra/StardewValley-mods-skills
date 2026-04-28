/**
 * Formatters for the check command output.
 */

/**
 * Map update status to display string.
 * @param {string} status
 * @returns {string}
 */
function mapStatus(status) {
  switch (status) {
    case 'up-to-date':
      return 'Up-to-date';
    case 'update-available':
      return 'Update available';
    case 'newer':
      return 'Newer (dev)';
    case 'unsupported':
      return 'Unsupported (Nexus/Other)';
    case 'no-release':
      return 'No release';
    case 'error':
      return 'Error';
    default:
      return status || 'Unknown';
  }
}

/**
 * Format check results as a table.
 * @param {Array} results - Array of CheckResult objects
 * @param {string} modsDir - Path to mods directory
 * @returns {string}
 */
function formatCheckTable(results, modsDir) {
  const lines = [];

  // Header
  lines.push('Name'.padEnd(30) + ' | ' + 'Status'.padEnd(20) + ' | ' + 'Download');
  lines.push('-'.repeat(30) + '-+-' + '-'.repeat(20) + '-+-' + '-'.repeat(40));

  // Counters
  let upToDate = 0;
  let updateAvailable = 0;
  let newer = 0;
  let unsupported = 0;
  let errors = 0;

  // Rows
  for (const r of results) {
    const name = (r.name || 'Unknown').substring(0, 30).padEnd(30);
    const status = mapStatus(r.update_status);
    const download = r.download_url || '-';

    lines.push(name + ' | ' + status.padEnd(20) + ' | ' + download);

    // Count
    if (r.update_status === 'up-to-date') upToDate++;
    else if (r.update_status === 'update-available') updateAvailable++;
    else if (r.update_status === 'newer') newer++;
    else if (r.update_status === 'unsupported') unsupported++;
    else if (r.update_status === 'error') errors++;
  }

  // Summary line
  lines.push('');
  const total = results.length;
  lines.push(
    `Checked ${total} mod${total !== 1 ? 's' : ''}: ` +
    `${upToDate} up-to-date, ${updateAvailable} update available, ` +
    `${unsupported} unsupported${errors > 0 ? `, ${errors} errors` : ''}`
  );

  return lines.join('\n');
}

/**
 * Format check results as JSON.
 * @param {object} result - Object with {checked_at, mods_dir, mods[], summary}
 * @returns {string}
 */
function formatCheckJson(result) {
  return JSON.stringify(result, null, 2);
}

module.exports = {
  formatCheckTable,
  formatCheckJson,
};
