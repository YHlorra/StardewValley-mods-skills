const { spawn } = require('child_process');
const readline = require('readline');

/**
 * Run git command and return promise.
 * @param {string[]} args - Git arguments
 * @param {string} cwd - Working directory
 * @returns {Promise<{stdout: string, stderr: string, code: number}>}
 */
function runGitCommand(args, cwd) {
  return new Promise((resolve, reject) => {
    const proc = spawn('git', args, { shell: true, cwd });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => { stdout += d; });
    proc.stderr.on('data', (d) => { stderr += d; });
    proc.on('close', (code) => {
      resolve({ stdout, stderr, code });
    });
  });
}

/**
 * List git history for mods in the repository.
 * Returns commit hashes and messages filtered by mod name.
 * @param {string} repoPath - Path to git repository root
 * @param {string} modName - Mod name to filter history
 * @returns {Promise<string[]>} Array of formatted strings: ["hash Update Mod v1.0 → v1.1", ...]
 */
async function listModHistory(repoPath, modName) {
  const result = await runGitCommand(['log', '--oneline'], repoPath);

  if (result.code !== 0) {
    return [];
  }

  const lines = result.stdout.split('\n').filter(Boolean);
  const filtered = lines.filter((line) => line.includes(modName));

  return filtered;
}

/**
 * Prompt user to select a commit from the list.
 * @param {string[]} commits - Array of commit strings
 * @returns {Promise<string | null>} Selected commit hash or null if cancelled
 */
function promptRollback(commits) {
  return new Promise((resolve) => {
    console.log('\nSelect a version to rollback to:\n');

    commits.forEach((commit, i) => {
      console.log(`  ${i + 1}. ${commit}`);
    });

    console.log('\nEnter number (or "q" to quit): ');

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question('> ', (answer) => {
      rl.close();

      if (answer.toLowerCase() === 'q' || answer.trim() === '') {
        resolve(null);
        return;
      }

      const idx = parseInt(answer, 10) - 1;
      if (isNaN(idx) || idx < 0 || idx >= commits.length) {
        console.log('Invalid selection.');
        resolve(null);
        return;
      }

      // Extract hash (first word) from commit string
      const hash = commits[idx].split(' ')[0];
      resolve(hash);
    });
  });
}

/**
 * Rollback mod to a specific commit.
 * @param {string} modPath - Path to mod folder
 * @param {string} commitHash - Commit hash to rollback to
 * @returns {Promise<{success: boolean, message: string}>}
 */
async function rollbackMod(modPath, commitHash) {
  // Confirmation prompt
  const confirmed = await confirmRollback();

  if (!confirmed) {
    return { success: false, message: 'Rollback cancelled.' };
  }

  // Run git checkout
  const result = await runGitCommand(
    ['checkout', commitHash, '--', '.'],
    modPath
  );

  if (result.code !== 0) {
    return { success: false, message: `Rollback failed: ${result.stderr}` };
  }

  return { success: true, message: `Rolled back to commit ${commitHash}` };
}

/**
 * Confirm rollback action with user.
 * @returns {Promise<boolean>}
 */
function confirmRollback() {
  return new Promise((resolve) => {
    console.log('\nWARNING: This will replace current files with files from the selected commit.');
    console.log('Are you sure? (y/N): ');

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question('> ', (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === 'y');
    });
  });
}

/**
 * Commit rollback action.
 * @param {string} modName - Mod name for commit message
 * @param {string} version - Version to rollback to
 * @param {string} cwd - Working directory
 * @returns {Promise<string>} Commit message
 */
async function gitRollback(modName, version, cwd) {
  const message = `Rollback ${modName} to v${version}`;

  // git add .
  const addResult = await runGitCommand(['add', '.'], cwd);
  if (addResult.code !== 0) {
    throw new Error(`git add failed: ${addResult.stderr}`);
  }

  // git commit
  const commitResult = await runGitCommand(['commit', '-m', message], cwd);

  if (commitResult.code !== 0) {
    throw new Error(`git commit failed: ${commitResult.stderr}`);
  }

  return message;
}

module.exports = {
  listModHistory,
  promptRollback,
  rollbackMod,
  gitRollback,
};