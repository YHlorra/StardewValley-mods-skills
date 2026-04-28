const { execSync } = require('child_process');

/**
 * Shared OpenCLI interface for Stardew Valley mods skill.
 *
 * ## Architecture note
 *
 * OpenCLI provides structured browser commands (browser click, browser state,
 * browser find, browser wait selector, etc.) that return JSON envelopes with
 * match_level, error codes, and fingerprints. We use these for light DOM
 * interactions wherever possible.
 *
 * The ONE exception is Shadow DOM. Nexus Mods uses Web Components
 * (<mod-file-download>, <download-modal>, <slow-download-prompt>) whose
 * interactive elements live inside shadowRoot. OpenCLI's structured commands
 * (state/find/click) operate on document.querySelectorAll and cannot
 * penetrate shadow DOM boundaries. For these elements we use browser eval
 * with element.shadowRoot.querySelector(), which is the only viable approach.
 *
 * Per OpenCLI spec: "eval is read-only" — we document every eval usage that
 * performs writes and explain why structured commands cannot be used.
 *
 * @see references/nexus-ui-paths.md
 */

/**
 * Run an opencli command via execSync.
 *
 * Rules for eval JS code:
 * - Collapsed to single line (cmd.exe cannot handle multi-line args)
 * - Must NOT use // comments (they'd eat the rest of the single-line code)
 * - Use single quotes for strings (avoid cmd.exe double-quote escaping)
 *
 * @param {string[]} args - opencli subcommand + arguments
 * @returns {string} stdout from opencli
 */
function runOpencliCommand(args) {
  if (args[0] === 'browser' && args[1] === 'eval' && args.length === 3) {
    const js = args[2].replace(/\r?\n/g, ' ').replace(/ +/g, ' ');
    const cmd = `opencli browser eval "${js}"`;
    try {
      return execSync(cmd, { shell: true, encoding: 'utf8' });
    } catch (e) {
      const preview = js.substring(0, 100);
      throw new Error(`eval[${preview}...] ` + (e.stderr || e.message));
    }
  }
  const cmd = 'opencli ' + args.join(' ');
  try {
    return execSync(cmd, { shell: true, encoding: 'utf8' });
  } catch (e) {
    throw new Error(e.stderr || e.message);
  }
}

/**
 * Parse OpenCLI JSON envelope, returning null on parse failure.
 * @param {string} output - Raw stdout from opencli
 * @returns {object|null}
 */
function parseEnvelope(output) {
  if (!output) return null;
  try {
    return JSON.parse(output.trim());
  } catch {
    return null;
  }
}

// ── Structured browser commands (light DOM) ──────────────────────

/**
 * Open a URL in the browser.
 * @param {string} url
 * @returns {string} stdout
 */
function openPage(url) {
  return runOpencliCommand(['browser', 'open', url]);
}

/**
 * Click an element by CSS selector (light DOM only).
 * Returns the parsed envelope or null on failure.
 * @param {string} selector - CSS selector
 * @param {object} [opts]
 * @param {number} [opts.nth] - nth match (for ambiguous selectors)
 * @returns {{clicked: boolean, target: string, matches_n: number, match_level: string} | {error: object} | null}
 */
function clickElement(selector, opts = {}) {
  const args = ['browser', 'click', selector];
  if (opts.nth !== undefined) args.push('--nth', String(opts.nth));
  try {
    const output = runOpencliCommand(args);
    return parseEnvelope(output);
  } catch (e) {
    return null;
  }
}

/**
 * Wait for a CSS selector to appear in the page (light DOM only).
 * @param {string} selector
 * @param {number} [timeoutMs=10000]
 * @returns {string} stdout
 */
function waitForSelector(selector, timeoutMs = 10000) {
  return runOpencliCommand(['browser', 'wait', 'selector', selector, '--timeout', String(timeoutMs)]);
}

/**
 * Wait for text to appear in the page.
 * @param {string} text
 * @param {number} [timeoutMs=10000]
 * @returns {string} stdout
 */
function waitForText(text, timeoutMs = 10000) {
  return runOpencliCommand(['browser', 'wait', 'text', text, '--timeout', String(timeoutMs)]);
}

/**
 * Hard sleep — last resort per OpenCLI spec.
 * Only use when no selector or text is predictable (e.g. SPA transitions,
 * shadow DOM renders, or browser download initiation).
 * @param {number} seconds
 * @returns {string} stdout
 */
function waitForPage(seconds) {
  return runOpencliCommand(['browser', 'wait', 'time', String(seconds)]);
}

/**
 * Get current page URL.
 * @returns {string} URL
 */
function getUrl() {
  return runOpencliCommand(['browser', 'get', 'url']).trim();
}

/**
 * Get current page title.
 * @returns {string} title
 */
function getTitle() {
  return runOpencliCommand(['browser', 'get', 'title']).trim();
}

// ── Eval-based commands (shadow DOM or complex traversal) ────────

/**
 * Evaluate JavaScript in the page.
 *
 * WARNING: Per OpenCLI spec, eval is READ-ONLY. Only use this for:
 * 1. Reading shadow DOM content (structured commands can't penetrate shadowRoot)
 * 2. Complex DOM traversal with text-based filtering (find/click lack this)
 * 3. Shadow DOM clicks — documented and unavoidable for Nexus Web Components
 *
 * Every write via eval must have a comment explaining why structured
 * commands cannot be used for that specific step.
 *
 * @param {string} jsCode - JavaScript to execute (IIFE returning JSON recommended)
 * @returns {string} eval result
 */
function evalInPage(jsCode) {
  return runOpencliCommand(['browser', 'eval', jsCode]);
}

module.exports = {
  runOpencliCommand,
  openPage,
  clickElement,
  waitForSelector,
  waitForText,
  waitForPage,
  getUrl,
  getTitle,
  evalInPage,
};
