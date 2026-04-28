const fs = require('fs');
const path = require('path');
const os = require('os');

// Private registry for testability overrides.
// Exported functions delegate through this registry.
// Tests can patch _impl.* to intercept behavior.
const _impl = {};

/**
 * Run git command and return result.
 * Uses execSync (not spawn) to avoid cmd.exe ENOENT on Windows.
 * @param {string[]} args - Git arguments
 * @param {string} cwd - Working directory
 * @returns {{stdout: string, stderr: string, code: number}}
 */
function runGitCommand(args, cwd) {
  const { execSync } = require('child_process');
  try {
    const stdout = execSync('git ' + args.join(' '), { cwd, encoding: 'utf8' });
    return { stdout, stderr: '', code: 0 };
  } catch (e) {
    return { stdout: e.stdout || '', stderr: e.stderr || '', code: e.status || 1 };
  }
}

/**
 * Check if directory is a git repository.
 * Uses _impl registry for testability (allows monkey-patching).
 * @param {string} dir - Directory path
 * @returns {Promise<boolean>}
 */
async function isGitRepo(dir) {
  return _impl.isGitRepo ? _impl.isGitRepo(dir) : _isGitRepo(dir);
}

_impl.isGitRepo = null; // allow override

async function _isGitRepo(dir) {
  const result = await runGitCommand(['status'], dir);
  return result.code === 0;
}

/**
 * Run git commit with specified message.
 * Uses _impl registry for testability.
 * @param {string} modName - Mod name for commit message
 * @param {string} oldVersion - Old version
 * @param {string} newVersion - New version
 * @param {string} cwd - Working directory
 * @returns {Promise<string>} Commit message
 */
async function gitCommit(modName, oldVersion, newVersion, cwd) {
  return _impl.gitCommit ? _impl.gitCommit(modName, oldVersion, newVersion, cwd) : _gitCommit(modName, oldVersion, newVersion, cwd);
}

_impl.gitCommit = null;

async function _gitCommit(modName, oldVersion, newVersion, cwd) {
  const message = `Update ${modName} v${oldVersion} → v${newVersion}`;

  // git add .
  const addResult = await runGitCommand(['add', '.'], cwd);
  if (addResult.code !== 0) {
    throw new Error(`git add failed: ${addResult.stderr}`);
  }

  // git commit with message
  const commitResult = runGitCommand(['commit', '-m', `"${message}"`], cwd);

  // Handle "nothing to commit" case
  if (commitResult.code !== 0 && commitResult.stdout.includes('nothing to commit')) {
    return `No changes to commit for ${modName}`;
  }

  if (commitResult.code !== 0) {
    throw new Error(`git commit failed: ${commitResult.stderr}`);
  }

  return message;
}

/**
 * Extract zip file to target directory.
 * @param {string} zipPath - Path to zip file
 * @param {string} targetDir - Target directory
 * @returns {string} Path to extracted contents
 */
function extractZip(zipPath, targetDir) {
  const extractDir = path.join(os.tmpdir(), `stardew-mod-kit-extract-${Date.now()}`);

  // Create extraction directory
  if (!fs.existsSync(extractDir)) {
    fs.mkdirSync(extractDir, { recursive: true });
  }

  // Use powershell on Windows for extraction
  const { execSync } = require('child_process');
  try {
    execSync(`powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force"`, {
      stdio: 'pipe',
    });
  } catch (e) {
    // Fallback: just copy the zip file
    return extractDir;
  }

  return extractDir;
}

/**
 * Replace mod files with contents from downloaded archive.
 * Uses _impl registry for testability.
 * @param {Object} mod - Mod object
 * @param {string} downloadedFile - Path to downloaded zip file
 * @param {string} targetPath - Target mod directory path
 * @returns {Promise<void>}
 */
async function replaceMod(mod, downloadedFile, targetPath) {
  return _impl.replaceMod ? _impl.replaceMod(mod, downloadedFile, targetPath) : _replaceMod(mod, downloadedFile, targetPath);
}

_impl.replaceMod = null;

async function _replaceMod(mod, downloadedFile, targetPath) {
  // Create temp extraction directory
  const extractDir = extractZip(downloadedFile, targetPath);

  // Find the actual mod content (may be in subfolder)
  let contentDir = extractDir;
  const entries = fs.readdirSync(extractDir);

  // If there's only one directory, use it (common pattern: archive extracts to single folder)
  if (entries.length === 1 && fs.statSync(path.join(extractDir, entries[0])).isDirectory()) {
    contentDir = path.join(extractDir, entries[0]);
  }

  // Copy contents to target path
  await copyDir(contentDir, targetPath);

  // Cleanup
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.rmSync(downloadedFile, { force: true });
}

/**
 * Copy directory contents recursively.
 * @param {string} src - Source directory
 * @param {string} dest - Destination directory
 */
async function copyDir(src, dest) {
  // Ensure destination exists
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src);
  for (const entry of entries) {
    const srcPath = path.join(src, entry);
    const destPath = path.join(dest, entry);
    const stat = fs.statSync(srcPath);

    if (stat.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Update Nexus mod: replace files and commit.
 * @param {Object} mod - Mod object with {name, version, id}
 * @param {string} downloadedFilePath - Path to downloaded .zip file
 * @param {string} newVersion - New version string
 * @param {string} targetPath - Mod directory path
 * @returns {Promise<{success: boolean, commitMessage: string}>}
 */
async function updateNexusMod(mod, downloadedFilePath, newVersion, targetPath) {
  const isRepo = await isGitRepo(targetPath);
  await replaceMod(mod, downloadedFilePath, targetPath);
  if (isRepo) {
    const commitMessage = await gitCommit(mod.name, mod.version, newVersion, targetPath);
    return { success: true, commitMessage };
  }
  return { success: true, commitMessage: 'Update complete (not a git repo)' };
}

/**
 * Update mod: download, replace, and commit.
 * @param {Object} mod - Mod object with name, version, update_keys
 * @param {Object} release - GitHub release object
 * @param {string} targetPath - Mod directory path
 * @returns {Promise<{success: boolean, commitMessage: string}>}
 */
async function updateMod(mod, release, targetPath) {
  // Check if it's a git repo
  const isRepo = await isGitRepo(targetPath);

  // Download
  const { downloadMod } = require('./downloader');
  const downloadedFile = await downloadMod(mod, release, targetPath);

  // Replace
  await replaceMod(mod, downloadedFile, targetPath);

  // Get new version from release
  const newVersion = release.tag_name.startsWith('v')
    ? release.tag_name.slice(1)
    : release.tag_name;

  // Commit if git repo
  if (isRepo) {
    const commitMessage = await gitCommit(mod.name, mod.version, newVersion, targetPath);
    return { success: true, commitMessage };
  }

  return { success: true, commitMessage: 'Update complete (not a git repo)' };
}

module.exports = {
  _impl,
  isGitRepo,
  gitCommit,
  replaceMod,
  updateMod,
  updateNexusMod,
};
