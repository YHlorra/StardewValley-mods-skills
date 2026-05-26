#!/usr/bin/env node

require('dotenv').config();
const path = require('path');
const { scanMods } = require('../src/scanner');
const { detectGamePath } = require('../src/detector');
const { formatTable, formatJson } = require('../src/output');

// Parse arguments
const args = process.argv.slice(2);
let modsPath = null;
let outputJson = false;
let verbose = false;
let subcommand = null;
let useCache = true;
let cachePath = path.join(__dirname, '..', 'mods.json');

// Detect subcommand
if (args[0] === 'check') {
  subcommand = 'check';
} else if (args[0] === 'update') {
  subcommand = 'update';
} else if (args[0] === 'rollback') {
  subcommand = 'rollback';
} else if (args[0] === 'install') {
  subcommand = 'install';
} else if (args[0] === 'setup-smapi') {
  subcommand = 'setup-smapi';
}

// Parse arguments (handle subcommand)
const parsedArgs = (subcommand === 'check' || subcommand === 'install') ? args.slice(1) : args;
for (let i = 0; i < parsedArgs.length; i++) {
  if (parsedArgs[i] === '--path' && parsedArgs[i + 1]) {
    modsPath = path.resolve(parsedArgs[++i]);
  } else if (parsedArgs[i] === '--json') {
    outputJson = true;
  } else if (parsedArgs[i] === '-v' || parsedArgs[i] === '--verbose') {
    verbose = true;
  } else if (parsedArgs[i] === '--cache') {
    useCache = true;
  } else if (parsedArgs[i] === '--no-cache') {
    useCache = false;
  } else if (parsedArgs[i] === '--cache-path' && parsedArgs[i + 1]) {
    cachePath = path.resolve(parsedArgs[++i]);
  }
}

// Check command
if (subcommand === 'check') {
  const fs = require('fs');
  const { checkModUpdates } = require('../src/checker');
  const { formatCheckTable, formatCheckJson } = require('../src/output-check');

  // Resolve mods directory
  if (!modsPath) {
    const gamePath = detectGamePath();
    if (!gamePath) {
      console.error('Stardew Valley not found. Use --path to specify mods directory.');
      process.exit(1);
    }
    modsPath = path.join(gamePath, 'mods');
  }

  // Check existence
  if (!fs.existsSync(modsPath)) {
    console.error('Mods directory not found. Use --path to specify.');
    process.exit(1);
  }

  // Scan
  const result = scanMods(modsPath, { useCache, cachePath });

  // Handle no mods
  if (result.mods.length === 0 && result.skipped.length === 0) {
    console.error('No mods found. Is this the correct directory?');
    process.exit(1);
  }

  // Check updates
  const gamePath = path.dirname(modsPath);
  checkModUpdates(result.mods, { gamePath }).then((checkResults) => {
    const checkedAt = new Date().toISOString();

    // Build summary
    const summary = {
      total: checkResults.length,
      up_to_date: checkResults.filter((r) => r.update_status === 'up-to-date').length,
      update_available: checkResults.filter((r) => r.update_status === 'update-available').length,
      newer: checkResults.filter((r) => r.update_status === 'newer').length,
      unsupported: checkResults.filter((r) => r.update_status === 'unsupported').length,
      errors: checkResults.filter((r) => r.update_status === 'error').length,
    };

    if (outputJson) {
      const jsonOutput = {
        checked_at: checkedAt,
        mods_dir: modsPath,
        mods: checkResults,
        summary,
      };
      console.log(formatCheckJson(jsonOutput));
    } else {
      console.log(formatCheckTable(checkResults, modsPath));
    }
  }).catch((err) => {
    console.error('Error checking updates:', err.message);
    process.exit(1);
  });

  return;
}

// Update command
if (subcommand === 'update') {
  const fs = require('fs');
  const { checkModUpdates } = require('../src/checker');
  const { updateMod, updateNexusMod } = require('../src/updater');
  const { detectGitHubSource } = require('../src/github');
  const { detectNexusSource } = require('../src/nexus');
  const { downloadNexusMod } = require('../src/downloader');

  // Get mod name from arguments
  const modName = args[1];
  if (!modName) {
    console.error('Usage: stardew-mod-kit update <mod-name> [--path <mods-dir>]');
    process.exit(1);
  }

  // Resolve mods directory
  if (!modsPath) {
    const gamePath = detectGamePath();
    if (!gamePath) {
      console.error('Stardew Valley not found. Use --path to specify mods directory.');
      process.exit(1);
    }
    modsPath = path.join(gamePath, 'mods');
  }

  // Check existence
  if (!fs.existsSync(modsPath)) {
    console.error('Mods directory not found. Use --path to specify.');
    process.exit(1);
  }

  // Scan and find target mod
  const result = scanMods(modsPath, { useCache, cachePath });
  const targetMod = result.mods.find((m) => m.name === modName);

  if (!targetMod) {
    console.error(`Mod not found: ${modName}`);
    process.exit(1);
  }

  console.log(`Checking for updates for ${targetMod.name}...`);

  // Check updates
  checkModUpdates([targetMod]).then((checkResults) => {
    const checkResult = checkResults[0];

    // For Nexus mods, allow updating even if version check failed (parse/fetch error)
    // The download flow uses browser clicks, not text scraping
    const canForceUpdate = checkResult.source_type === 'nexus'
      && (checkResult.update_status === 'parse-error' || checkResult.update_status === 'fetch-error');

    if (checkResult.update_status !== 'update-available' && !canForceUpdate) {
      const statusMsg = {
        'up-to-date': `${targetMod.name} is already up-to-date`,
        'newer': `${targetMod.name} is newer than remote (dev version?)`,
      };
      console.log(statusMsg[checkResult.update_status] || `${targetMod.name} cannot be updated`);
      return;
    }

    if (canForceUpdate) {
      console.log(`Version check failed (${checkResult.update_status}), proceeding with download anyway...`);
    }

    // Handle by source type
    if (checkResult.source_type === 'github') {
      const githubSource = detectGitHubSource(targetMod.update_keys || []);
      if (!githubSource) {
        console.error('GitHub source not found in mod manifest.');
        return;
      }

      const { fetchLatestRelease } = require('../src/github');
      return fetchLatestRelease(githubSource.owner, githubSource.repo).then((release) => {
        if (!release) {
          console.error('No release found.');
          return;
        }
        console.log(`Updating to ${release.tag_name}...`);
        const modPath = path.join(modsPath, targetMod.folderName);
        return updateMod(targetMod, release, modPath);
      }).then((updateResult) => {
        if (updateResult) {
          console.log(`Update complete. ${updateResult.commitMessage}`);
        }
      });
    } else if (checkResult.source_type === 'nexus') {
      const nexusSource = detectNexusSource(targetMod.update_keys || []);
      if (!nexusSource) {
        console.error('Nexus source not found in mod manifest.');
        return;
      }

      console.log(`Downloading from Nexus...`);
      const modPath = path.join(modsPath, targetMod.folderName);
      const newVersion = checkResult.remote_version || 'unknown';
      return downloadNexusMod(targetMod, nexusSource.id)
        .then((downloadedFilePath) => {
          console.log(`Download complete: ${downloadedFilePath}`);
          console.log(`Updating to ${newVersion}...`);
          return updateNexusMod(targetMod, downloadedFilePath, newVersion, modPath);
        })
        .then((updateResult) => {
          console.log(`Update complete. ${updateResult.commitMessage}`);
          console.log(`New version: ${newVersion}`);
        })
        .catch((err) => {
          console.error(`Update failed: ${err.message}`);
          process.exit(1);
        });
    } else {
      console.error('Update not supported for this mod source type.');
    }
  }).catch((err) => {
    console.error('Error updating mod:', err.message);
    process.exit(1);
  });

  return;
}

// Install command
if (subcommand === 'install') {
  const fs = require('fs');
  const { installMod } = require('../src/installer');

  const modId = args[1];
  if (!modId) {
    console.error('Usage: stardew-mod-kit install <mod-id> [--path <mods-dir>]');
    process.exit(1);
  }

  // Resolve mods directory
  if (!modsPath) {
    const gamePath = detectGamePath();
    if (!gamePath) {
      console.error('Stardew Valley not found. Use --path to specify mods directory.');
      process.exit(1);
    }
    modsPath = path.join(gamePath, 'mods');
  }

  if (!fs.existsSync(modsPath)) {
    console.error('Mods directory not found: ' + modsPath);
    process.exit(1);
  }

  const downloadsDir = process.env.STARDEW_MOD_KIT_DOWNLOAD_DIR || path.join(process.cwd(), 'downloads');

  installMod(modId, modsPath, downloadsDir).then(function(result) {
    if (result.success) {
      console.log('Install complete. Run scan to verify: node scripts/bin/cli.js scan');
    }
    process.exit(result.success ? 0 : 1);
  }).catch(function(err) {
    console.error('Install error:', err.message);
    process.exit(1);
  });

  return;
}

// Rollback command
if (subcommand === 'rollback') {
  const { listModHistory, promptRollback, rollbackMod, gitRollback } = require('../src/rollback');

  // Get mod name from arguments
  const modName = args[1];
  if (!modName) {
    console.error('Usage: stardew-mod-kit rollback <mod-name>');
    process.exit(1);
  }

  // Resolve mods directory
  if (!modsPath) {
    const gamePath = detectGamePath();
    if (!gamePath) {
      console.error('Stardew Valley not found. Use --path to specify mods directory.');
      process.exit(1);
    }
    modsPath = path.join(gamePath, 'mods');
  }

  const modPath = path.join(modsPath, modName);

  console.log(`Listing history for ${modName}...`);

  // Get history and prompt user
  listModHistory(modsPath, modName).then((commits) => {
    if (commits.length === 0) {
      console.log('No update history found for this mod.');
      console.log('Make sure the mods directory is a git repository and mods have been updated.');
      process.exit(1);
    }

    return promptRollback(commits);
  }).then((commitHash) => {
    if (!commitHash) {
      console.log('Rollback cancelled.');
      return null;
    }

    return rollbackMod(modPath, commitHash);
  }).then((result) => {
    if (!result) return; // cancelled

    if (!result.success) {
      console.error(result.message);
      process.exit(1);
    }

    console.log(result.message);
    console.log('Rollback complete.');

    // Commit rollback
    return gitRollback(modName, 'previous', modsPath);
  }).then((msg) => {
    if (msg) {
      console.log(`Committed: ${msg}`);
    }
  }).catch((err) => {
    console.error('Error rolling back mod:', err.message);
    process.exit(1);
  });

  return;
}

// Setup-smapi command
if (subcommand === 'setup-smapi') {
  const { setupSmapi } = require('../src/smapi');

  // Parse --check and --force flags
  let checkOnly = false;
  let force = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') checkOnly = true;
    if (args[i] === '--force') force = true;
  }

  // Resolve game path
  if (!modsPath) {
    const gamePath = detectGamePath();
    if (!gamePath) {
      console.error('Stardew Valley not found. Use --path to specify game directory.');
      process.exit(1);
    }
    modsPath = gamePath; // For smapi, --path means game root, not Mods
  }

  console.log(checkOnly
    ? 'Checking SMAPI status...'
    : 'Setting up SMAPI...');

  setupSmapi(modsPath, { checkOnly, force }).then((result) => {
    if (outputJson) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    // Status line
    const statusIcons = {
      'not-installed': '[MISSING]',
      'up-to-date': '[OK]',
      'update-available': '[UPDATE]',
      'error': '[ERROR]',
    };
    console.log(`${statusIcons[result.status] || ''} ${result.message}`);

    if (result.installedVersion) {
      console.log(`  Installed: v${result.installedVersion}`);
    }
    if (result.latestVersion && result.status !== 'up-to-date') {
      console.log(`  Latest:    v${result.latestVersion}`);
    }

    // Steam launch option
    if (result.steamOption) {
      console.log('');
      console.log('  Steam Launch Option:');
      console.log(`  ${result.steamOption}`);
      console.log('');
      console.log('  Copy the line above to:');
      console.log('  Steam → right-click Stardew Valley → Properties → Launch Options');
    }

    // Cleaned folders
    if (result.cleanedFolders && result.cleanedFolders.length > 0) {
      console.log('');
      console.log(`  Cleaned ${result.cleanedFolders.length} old installer folder(s):`);
      for (const f of result.cleanedFolders) {
        console.log(`    - ${f}`);
      }
    }
  }).catch((err) => {
    console.error('SMAPI setup failed:', err.message);
    process.exit(1);
  });

  return;
}

// Original scan command (backward compatibility)
if (!modsPath) {
  const gamePath = detectGamePath();
  if (!gamePath) {
    console.error('Stardew Valley not found. Use --path to specify mods directory.');
    process.exit(1);
  }
  modsPath = path.join(gamePath, 'mods');
}

// Check existence
const fs = require('fs');
if (!fs.existsSync(modsPath)) {
  console.error('Mods directory not found. Use --path to specify.');
  process.exit(1);
}

// Scan
const result = scanMods(modsPath, { useCache, cachePath });

// Handle no mods
if (result.mods.length === 0 && result.skipped.length === 0) {
  console.error('No mods found. Is this the correct directory?');
  process.exit(1);
}

// Output
if (outputJson) {
  console.log(formatJson(result));
} else {
  console.log(formatTable(result.mods, verbose, modsPath, result.skipped));
}
