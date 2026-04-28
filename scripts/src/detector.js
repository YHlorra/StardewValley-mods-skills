const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

/**
 * Get Steam installation path from Windows registry.
 * @returns {string|null} Steam directory path or null
 */
function getSteamPathFromRegistry() {
  try {
    const result = execSync(
      'powershell -Command "Get-ItemProperty -Path \'HKCU:\\Software\\Valve\\Steam\' -Name SteamPath -ErrorAction SilentlyContinue | Select-Object -ExpandProperty SteamPath"',
      { encoding: 'utf8', windowsHide: true }
    ).trim();
    if (result) {
      return result.replace(/\//g, '\\');
    }
  } catch (e) {}
  return null;
}

/**
 * Parse libraryfolders.vdf to get all Steam library paths.
 * @param {string} steamPath - Steam root directory
 * @returns {string[]} Array of library paths
 */
function parseLibraryFolders(steamPath) {
  const vdfPath = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
  const libs = [steamPath];

  if (!fs.existsSync(vdfPath)) {
    return libs;
  }

  try {
    const content = fs.readFileSync(vdfPath, 'utf-8');
    const pathMatches = content.match(/"path"\s+"([^"]+)"/g);
    if (pathMatches) {
      for (const m of pathMatches) {
        const libPath = m.match(/"path"\s+"([^"]+)"/)[1].replace(/\\\\/g, '\\');
        if (!libs.includes(libPath)) {
          libs.push(libPath);
        }
      }
    }
  } catch (e) {
    // parse failed, use steamPath only
  }
  return libs;
}

/**
 * Detect Stardew Valley game path by querying registry and parsing Steam libraryfolders.vdf.
 * @returns {string|null} game directory path or null
 */
function detectGamePath() {
  const steamPath = getSteamPathFromRegistry();
  if (!steamPath) {
    return null;
  }

  const libs = parseLibraryFolders(steamPath);
  const GAME_NAME = 'Stardew Valley';

  for (const lib of libs) {
    const gameDir = path.join(lib, 'steamapps', 'common', GAME_NAME);
    if (fs.existsSync(gameDir)) {
      return gameDir;
    }
  }

  return null;
}

/**
 * Get mods directory path from game path.
 * @param {string} gamePath
 * @returns {string}
 */
function getModsDir(gamePath) {
  return path.join(gamePath, 'mods');
}

module.exports = { detectGamePath, getModsDir };
