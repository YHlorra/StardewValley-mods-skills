const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

// ── Version detection ────────────────────────────────────────────

/**
 * Read installed SMAPI version from game root directory.
 * Checks StardewModdingAPI.dll → ProductVersion via PowerShell.
 * @param {string} gamePath - Path to Stardew Valley game root
 * @returns {{installed: boolean, version: string|null, path: string}}
 */
function getInstalledVersion(gamePath) {
  const dllPath = path.join(gamePath, 'StardewModdingAPI.dll');
  const exePath = path.join(gamePath, 'StardewModdingAPI.exe');

  if (!fs.existsSync(dllPath) && !fs.existsSync(exePath)) {
    return { installed: false, version: null, path: gamePath };
  }

  let version = null;
  try {
    const output = execSync(
      `powershell -Command "(Get-Item '${dllPath}').VersionInfo.ProductVersion"`,
      { encoding: 'utf8', windowsHide: true }
    ).trim();
    // Strip build metadata (+commit) and leading 'v'
    if (output) {
      version = output.replace(/\+.*$/, '').replace(/^v/, '');
    }
  } catch (e) {
    // Fallback: try wmic on older Windows
    try {
      const output = execSync(
        `wmic datafile where "name='${dllPath.replace(/\\/g, '\\\\')}'" get Version /value`,
        { encoding: 'utf8', windowsHide: true }
      ).trim();
      const match = output.match(/Version=(\S+)/);
      if (match) version = match[1];
    } catch (_) {}
  }

  return { installed: true, version, path: gamePath };
}

// ── GitHub release fetching ──────────────────────────────────────

/**
 * Fetch latest SMAPI release info from GitHub API.
 * Uses the same cache mechanism as src/github.js.
 * @returns {Promise<{tag_name: string, version: string, download_url: string, asset_name: string} | null>}
 */
async function fetchLatestRelease() {
  const CACHE_DIR = '.stardew-mod-kit/cache';
  const cachePath = path.join(CACHE_DIR, 'github-Pathoschild-SMAPI.json');
  const CACHE_TTL = 60 * 60 * 1000; // 1 hour

  // Check cache
  try {
    if (fs.existsSync(cachePath)) {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf-8'));
      if (Date.now() - cached.cached_at < CACHE_TTL && cached.data) {
        return cached.data;
      }
    }
  } catch (_) {}

  // Fetch from GitHub API
  let response;
  try {
    response = await fetch('https://api.github.com/repos/Pathoschild/SMAPI/releases/latest', {
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'stardew-mod-kit',
      },
    });
  } catch (e) {
    return null;
  }

  if (response.status !== 200) return null;

  const data = await response.json();

  // Find the installer zip asset (not the "double-zipped" variant)
  const installer = (data.assets || []).find(
    (a) => a.name.endsWith('-installer.zip') && !a.name.includes('double-zipped')
  );
  if (!installer) return null;

  const tag = data.tag_name.startsWith('v') ? data.tag_name.slice(1) : data.tag_name;
  const release = {
    tag_name: data.tag_name,
    version: tag,
    download_url: installer.browser_download_url,
    asset_name: installer.name,
  };

  // Write cache
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(cachePath, JSON.stringify({
      data: release,
      cached_at: Date.now(),
    }), 'utf-8');
  } catch (_) {}

  return release;
}

// ── Update checking ───────────────────────────────────────────────

const { spawn } = require('child_process');

/**
 * Run SMAPI and capture update check output.
 * SMAPI prints "Loaded N mods:" and "You can update N mods:" to console
 * during startup, before the game window opens.
 * @param {string} gamePath - Path to Stardew Valley game root
 * @returns {Promise<{loaded: Array, updates: Array}>}
 *   loaded: [{name, version}] from SMAPI log
 *   updates: [{name, remoteVersion, url, localVersion}] from SMAPI log
 */
function checkModUpdates(gamePath) {
  return new Promise((resolve) => {
    const exePath = path.join(gamePath, 'StardewModdingAPI.exe');
    const loaded = [];
    const updates = [];
    let timedOut = false;

    // SMAPI outputs update info within first ~10 seconds, then game starts
    const proc = spawn(exePath, ['--no-terminal'], {
      cwd: gamePath,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const timeout = setTimeout(() => {
      timedOut = true;
      try { proc.kill(); } catch (_) {}
    }, 15000);

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (chunk) => { stdout += chunk; });
    proc.stderr.on('data', (chunk) => { stderr += chunk; });

    proc.on('close', () => {
      clearTimeout(timeout);
      if (timedOut) {
        // Process was killed after timeout - output should be complete
        // SMAPI prints update info in first few seconds
      }
      const output = stdout + stderr;

      // Parse "Loaded N mods:" lines
      // Format: [SMAPI]    <Name> <Version> by <Author> | <Description>
      const loadedMatch = output.match(/\[SMAPI\] Loaded (\d+) mods:/);
      if (loadedMatch) {
        const lines = output.split('\n');
        let capture = false;
        for (const line of lines) {
          if (line.includes('[SMAPI]    ')) {
            // Mod info line: "    <Name> <Version> by <Author> | ..."
            const match = line.match(/\[SMAPI\]\s+\s*([^\s]+)\s+([^\s]+)/);
            if (match) {
              loaded.push({ name: match[1], version: match[2] });
            }
          }
        }
      }

      // Parse "You can update N mods:" lines
      // Format: [SMAPI]    <Name> <remoteVersion>: <url> (you have <localVersion>)
      const updateMatch = output.match(/\[SMAPI\] You can update (\d+) mods:/);
      if (updateMatch) {
        const lines = output.split('\n');
        for (const line of lines) {
          if (line.includes('[SMAPI]    ') && line.includes('(you have')) {
            // "    <Name> <remoteVersion>: <url> (you have <localVersion>)"
            const match = line.match(/\[SMAPI\]\s+\s*([^\s]+)\s+([^\s:]+):\s+(\S+)\s+\(you have\s+([^\)]+)\)/);
            if (match) {
              updates.push({
                name: match[1],
                remoteVersion: match[2],
                url: match[3],
                localVersion: match[4],
              });
            }
          }
        }
      }

      resolve({ loaded, updates });
    });

    proc.on('error', () => {
      clearTimeout(timeout);
      resolve({ loaded, updates });
    });
  });
}

// ── Installation ─────────────────────────────────────────────────

/**
 * Download SMAPI installer zip from GitHub to a temp file.
 * @param {string} downloadUrl
 * @returns {Promise<string>} Path to downloaded zip
 */
async function downloadInstaller(downloadUrl) {
  const tmpPath = path.join(os.tmpdir(), `stardew-mod-kit-smapi-${Date.now()}.zip`);

  const response = await fetch(downloadUrl);
  if (!response.ok) {
    throw new Error(`SMAPI download failed: ${response.status} ${response.statusText}`);
  }

  const fileData = await response.arrayBuffer();
  fs.writeFileSync(tmpPath, Buffer.from(fileData));
  return tmpPath;
}

/**
 * Extract a zip file to a temp directory.
 * Uses PowerShell Expand-Archive on Windows.
 * @param {string} zipPath
 * @returns {string} Path to extracted directory
 */
function extractInstaller(zipPath) {
  const extractDir = path.join(os.tmpdir(), `stardew-mod-kit-smapi-extract-${Date.now()}`);

  if (!fs.existsSync(extractDir)) {
    fs.mkdirSync(extractDir, { recursive: true });
  }

  execSync(
    `powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force"`,
    { stdio: 'pipe', windowsHide: true }
  );

  // The zip extracts as: <extractDir>/SMAPI X.Y.Z installer/
  // Find the actual installer directory
  const entries = fs.readdirSync(extractDir);
  const installerDir = entries.find(
    (e) => e.startsWith('SMAPI') && e.includes('installer') && fs.statSync(path.join(extractDir, e)).isDirectory()
  );

  return installerDir ? path.join(extractDir, installerDir) : extractDir;
}

/**
 * Run the SMAPI Windows installer and return its output.
 * Captures stdout to extract the Steam launch option.
 * @param {string} installerDir - Path to extracted installer directory
 * @returns {{success: boolean, output: string, steamOption: string|null}}
 */
function runWindowsInstaller(installerDir) {
  const batPath = path.join(installerDir, 'install on Windows.bat');

  if (!fs.existsSync(batPath)) {
    return { success: false, output: '', steamOption: null, error: 'Installer .bat not found' };
  }

  let output = '';
  try {
    // Run the .bat from its own directory (installer expects to run from its folder)
    output = execSync(`"${batPath}"`, {
      cwd: installerDir,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 60000,
    });
  } catch (e) {
    // The .bat may exit non-zero but still have useful output
    output = e.stdout || e.stderr || '';
  }

  // Parse the Steam launch option from installer output
  // SMAPI installer prints green text with the exact launch option
  // Pattern: "path\to\StardewModdingAPI.exe" %command%
  const steamMatch = output.match(/"([^"]+?StardewModdingAPI\.exe)"\s*%command%/);
  const steamOption = steamMatch ? steamMatch[0] : null;

  return { success: true, output, steamOption };
}

// ── Cleanup ──────────────────────────────────────────────────────

/**
 * Remove old SMAPI installer folders from Mods directory.
 * These are leftovers from previous manual installations.
 * @param {string} modsDir - Path to Mods directory
 * @returns {string[]} List of removed folder names
 */
function cleanupOldInstallers(modsDir) {
  if (!fs.existsSync(modsDir)) return [];

  const removed = [];
  try {
    const entries = fs.readdirSync(modsDir);
    for (const entry of entries) {
      // Match "SMAPI X.X.X installer" pattern
      if (/^SMAPI\s+\d+\.\d+\.\d+\s+installer$/i.test(entry)) {
        const fullPath = path.join(modsDir, entry);
        if (fs.statSync(fullPath).isDirectory()) {
          fs.rmSync(fullPath, { recursive: true, force: true });
          removed.push(entry);
        }
      }
    }
  } catch (e) {
    // Non-critical — mods dir may not exist or be inaccessible
  }
  return removed;
}

// ── Combined workflow ────────────────────────────────────────────

/**
 * Full SMAPI setup: check status, download, install, output config.
 *
 * @param {string} gamePath - Path to Stardew Valley game root
 * @param {object} [opts]
 * @param {boolean} [opts.checkOnly=false] - Only check status, don't install
 * @param {boolean} [opts.force=false] - Reinstall even if up-to-date
 * @returns {Promise<{
 *   status: 'not-installed'|'up-to-date'|'update-available'|'error',
 *   installedVersion: string|null,
 *   latestVersion: string|null,
 *   steamOption: string|null,
 *   cleanedFolders: string[],
 *   message: string
 * }>}
 */
async function setupSmapi(gamePath, opts = {}) {
  const { checkOnly = false, force = false } = opts;
  const modsDir = path.join(gamePath, 'Mods');

  // 1. Check local state
  const local = getInstalledVersion(gamePath);

  // 2. Fetch latest
  let latestRelease = null;
  let latestVersion = null;
  try {
    latestRelease = await fetchLatestRelease();
    latestVersion = latestRelease ? latestRelease.version : null;
  } catch (e) {
    // Network errors are non-fatal for check-only mode
  }

  // 3. Determine status
  let status;
  if (!local.installed) {
    status = 'not-installed';
  } else if (!latestVersion) {
    status = 'up-to-date'; // Can't determine, assume OK
  } else if (local.version === latestVersion) {
    status = 'up-to-date';
  } else {
    status = 'update-available';
  }

  // 4. Check-only mode — return status
  if (checkOnly || (status === 'up-to-date' && !force)) {
    const messages = {
      'not-installed': `SMAPI not installed. Run: stardew-mod-kit setup-smapi --path "${gamePath}"`,
      'up-to-date': `SMAPI is up-to-date (v${local.version}).`,
      'update-available': `SMAPI update available: v${local.version} → v${latestVersion}. Run: stardew-mod-kit setup-smapi --path "${gamePath}"`,
    };
    return {
      status,
      installedVersion: local.version,
      latestVersion,
      steamOption: null,
      cleanedFolders: [],
      message: messages[status] || 'Unknown status',
    };
  }

  // 5. Full install/update
  if (!latestRelease) {
    return {
      status: 'error',
      installedVersion: local.version,
      latestVersion: null,
      steamOption: null,
      cleanedFolders: [],
      message: 'Cannot fetch latest SMAPI release from GitHub. Check network.',
    };
  }

  // Download
  let zipPath;
  try {
    zipPath = await downloadInstaller(latestRelease.download_url);
  } catch (e) {
    return {
      status: 'error',
      installedVersion: local.version,
      latestVersion,
      steamOption: null,
      cleanedFolders: [],
      message: `SMAPI download failed: ${e.message}`,
    };
  }

  // Extract
  let installerDir;
  try {
    installerDir = extractInstaller(zipPath);
  } catch (e) {
    return {
      status: 'error',
      installedVersion: local.version,
      latestVersion,
      steamOption: null,
      cleanedFolders: [],
      message: `SMAPI extraction failed: ${e.message}`,
    };
  }

  // Run installer
  const installResult = runWindowsInstaller(installerDir);

  // Cleanup
  const cleanedFolders = cleanupOldInstallers(modsDir);

  // Clean up temp files
  try { fs.rmSync(zipPath, { force: true }); } catch (_) {}
  try { fs.rmSync(path.dirname(installerDir), { recursive: true, force: true }); } catch (_) {}

  if (!installResult.success) {
    return {
      status: 'error',
      installedVersion: local.version,
      latestVersion,
      steamOption: null,
      cleanedFolders,
      message: `SMAPI installer failed: ${installResult.error}`,
    };
  }

  // Verify installation
  const verifyResult = getInstalledVersion(gamePath);
  const newVersion = verifyResult.version || latestVersion;

  return {
    status: 'up-to-date',
    installedVersion: newVersion,
    latestVersion,
    steamOption: installResult.steamOption,
    cleanedFolders,
    message: `SMAPI ${newVersion} installed successfully.`,
  };
}

module.exports = {
  getInstalledVersion,
  fetchLatestRelease,
  downloadInstaller,
  extractInstaller,
  runWindowsInstaller,
  cleanupOldInstallers,
  setupSmapi,
  checkModUpdates,
};
