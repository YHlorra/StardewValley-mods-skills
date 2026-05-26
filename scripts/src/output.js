/**
 * Format scan results as a table (default output).
 * @param {Array} mods
 * @param {boolean} verbose
 * @param {string} modsDir
 * @param {Array} skipped
 */
function formatTable(mods, verbose, modsDir, skipped) {
  const lines = [];

  if (mods.length === 0) {
    lines.push('No mods found. Is this the correct directory?');
    return lines.join('\n');
  }

  // Column widths
  const nameWidth = Math.min(Math.max(...mods.map(m => m.name.length), 20), 40);
  const descWidth = Math.min(Math.max(...mods.map(m => (m.description || '').length), 30), 50);
  const versionWidth = 12;
  const sourceWidth = 25;

  // Header
  const header = [
    'Name'.padEnd(nameWidth),
    'Description'.padEnd(descWidth),
    'Version'.padEnd(versionWidth),
    'Source',
  ].join('  ');
  lines.push(header);
  lines.push('-'.repeat(header.length));

  // Rows
  for (const mod of mods) {
    const source = (mod.update_keys || []).join(', ') || '-';
    const name = mod.name.substring(0, nameWidth).padEnd(nameWidth);
    const desc = (mod.description || '');
    const descStr = desc.length > descWidth ? desc.substring(0, descWidth - 3) + '...' : desc.padEnd(descWidth);
    const version = mod.version.padEnd(versionWidth);
    const sourceStr = source.substring(0, sourceWidth).padEnd(sourceWidth);
    lines.push(`${name}  ${descStr}  ${version}  ${sourceStr}`);
    if (verbose) {
      lines.push(`  Path: ${mod.path}`);
    }
  }

  // Skipped warnings
  for (const s of skipped) {
    lines.push(`Skipped: ${s.name} (${s.reason})`);
  }

  // Summary
  lines.push(`\nFound ${mods.length} mod${mods.length !== 1 ? 's' : ''} in ${modsDir}. ${skipped.length} skipped.`);

  return lines.join('\n');
}

/**
 * Format scan results as JSON.
 * @param {object} result
 */
function formatJson(result) {
  return JSON.stringify(result, null, 2);
}

module.exports = { formatTable, formatJson };