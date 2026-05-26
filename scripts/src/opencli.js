const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * Shared OpenCLI interface for Stardew Valley mods skill.
 *
 * OpenCLI provides structured browser commands (click, state, find, wait, etc.)
 * that return JSON envelopes. We use these for light DOM interactions wherever
 * possible.
 *
 * The ONE exception is Shadow DOM. Nexus Mods uses Web Components
 * (<mod-file-download>, <download-modal>, <slow-download-prompt>) whose
 * interactive elements live inside shadowRoot. OpenCLI's structured commands
 * operate on document.querySelectorAll and cannot penetrate shadow DOM.
 * For these elements we use browser eval with element.shadowRoot.querySelector().
 *
 * @see references/nexus-ui-paths.md
 */

// ── Session resolution ──────────────────────────────────────────

let _session = null;

/**
 * Resolve the OpenCLI browser session name.
 * Priority: env OPENCLI_SESSION > opencli doctor autodetect > 'stardew'
 */
function resolveSession() {
  if (_session) return _session;
  if (process.env.OPENCLI_SESSION) {
    _session = process.env.OPENCLI_SESSION;
    return _session;
  }
  try {
    const out = execSync('opencli doctor', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    const m = out.match(/•\s+(\S+):\s+connected/);
    if (m) { _session = m[1]; return _session; }
  } catch (_) {}
  _session = 'stardew';
  return _session;
}

function getSession() { return resolveSession(); }

// ── Shell-safe URL quoting ───────────────────────────────────────

function quoteUrl(url) {
  // cmd.exe interprets & as command separator; wrap URL in double quotes
  if (process.platform === 'win32') return '"' + url.replace(/"/g, '\\"') + '"';
  return "'" + url.replace(/'/g, "\\'") + "'";
}

// ── Low-level exec ───────────────────────────────────────────────

function runOpencliCommand(args) {
  const cmd = 'opencli ' + args.join(' ');
  try {
    return execSync(cmd, { shell: true, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Error(e.stderr || e.message);
  }
}

function parseEnvelope(output) {
  if (!output) return null;
  try { return JSON.parse(output.trim()); } catch { return null; }
}

// ── Structured browser commands ──────────────────────────────────

function openPage(url) {
  const session = getSession();
  return runOpencliCommand(['browser', session, 'open', quoteUrl(url)]);
}

function findByText(text, limit) {
  const session = getSession();
  const args = ['browser', session, 'find', '--text', text];
  if (limit) args.push('--limit', String(limit));
  const out = runOpencliCommand(args);
  return parseEnvelope(out);
}

function clickRef(ref) {
  const session = getSession();
  const out = runOpencliCommand(['browser', session, 'click', String(ref)]);
  return parseEnvelope(out);
}

function clickElement(selector, opts) {
  const session = getSession();
  const args = ['browser', session, 'click', selector];
  if (opts && opts.nth !== undefined) args.push('--nth', String(opts.nth));
  const out = runOpencliCommand(args);
  return parseEnvelope(out);
}

function waitForSelector(selector, timeoutMs) {
  const session = getSession();
  return runOpencliCommand(['browser', session, 'wait', 'selector', selector,
    '--timeout', String(timeoutMs || 10000)]);
}

function waitForText(text, timeoutMs) {
  const session = getSession();
  return runOpencliCommand(['browser', session, 'wait', 'text', text,
    '--timeout', String(timeoutMs || 10000)]);
}

function waitForPage(seconds) {
  const session = getSession();
  return runOpencliCommand(['browser', session, 'wait', 'time', String(seconds || 3)]);
}

function waitDownload(timeoutMs) {
  const session = getSession();
  const args = ['browser', session, 'wait', 'download'];
  if (timeoutMs) args.push('--timeout', String(timeoutMs));
  const out = runOpencliCommand(args);
  return parseEnvelope(out);
}

function getUrl() {
  const session = getSession();
  return runOpencliCommand(['browser', session, 'get', 'url']).trim();
}

function getTitle() {
  const session = getSession();
  return runOpencliCommand(['browser', session, 'get', 'title']).trim();
}

function evalInPage(jsCode) {
  const session = getSession();
  const collapsed = jsCode.replace(/\r?\n/g, ' ').replace(/  +/g, ' ');
  return runOpencliCommand(['browser', session, 'eval', collapsed]);
}

// ── Shadow DOM helpers ───────────────────────────────────────────

/**
 * Click the "Slow download" button inside <mod-file-download> shadow DOM.
 * This is unavoidable — OpenCLI structured commands cannot penetrate shadowRoot.
 */
function clickSlowDownload() {
  return evalInPage(
    "var md=document.querySelector('mod-file-download');" +
    "if(md&&md.shadowRoot){var btn=md.shadowRoot.querySelector('button');" +
    "if(btn){btn.click();return'clicked:'+btn.textContent.trim()}" +
    "return'no-btn'}return'no-md'"
  );
}

// ── Dependency checking ──────────────────────────────────────────

/**
 * Extract dependency names and Nexus IDs from the requirements popup.
 * Call after clicking Manual on a mod page with Path A.
 * @returns {{name: string, nexusId: string|null}[]}
 */
function getPopupDependencies() {
  const raw = evalInPage(
    "var a=document.querySelectorAll('.mfp-content a');" +
    "var r=[];for(var i=0;i<a.length;i++){" +
    "var h=a[i].getAttribute('href')||'';var m=h.match(/mods\\/(\\d+)/);" +
    "var t=a[i].textContent.trim().replace(/chevron_right/g,'');" +
    "if(t&&t!=='Download'&&a[i].offsetParent!==null)r.push({name:t,nexusId:m?m[1]:null})" +
    "}JSON.stringify(r)"
  );
  try { return JSON.parse(raw.trim()); } catch { return []; }
}

/**
 * Find the Download link in the requirements popup and click it.
 * Returns true if clicked successfully.
 */
function clickPopupDownload() {
  const result = findByText('Download', 3);
  if (!result || !result.entries) return false;
  const dl = result.entries.find(function(e) {
    return e.visible && e.attrs.href && e.attrs.href.indexOf('file_id') !== -1;
  });
  if (!dl) return false;
  clickRef(dl.ref);
  return true;
}

module.exports = {
  runOpencliCommand,
  getSession,
  openPage,
  findByText,
  clickRef,
  clickElement,
  waitForSelector,
  waitForText,
  waitForPage,
  waitDownload,
  getUrl,
  getTitle,
  evalInPage,
  clickSlowDownload,
  getPopupDependencies,
  clickPopupDownload,
};
