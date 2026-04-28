const fs = require('fs');
const path = require('path');

/**
 * GitHub source detection patterns (priority order)
 */
const GITHUB_PATTERNS = [
  /^github:([^\/]+)\/([^\/]+)$/i,                                   // github:owner/repo (case-insensitive)
  /^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)(?:\/.*)?$/i,          // GitHub URL
  /^([a-zA-Z0-9-]+)\/([a-zA-Z0-9-._]+)$/,                            // owner/repo fallback
];

const CACHE_DIR = '.stardew-mod-kit/cache';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Detect GitHub source from update_keys array.
 * @param {string[]} updateKeys - Array of update keys from manifest.json
 * @returns {{owner: string, repo: string, sourceKey: string} | null}
 */
function detectGitHubSource(updateKeys) {
  if (!updateKeys || !Array.isArray(updateKeys) || updateKeys.length === 0) {
    return null;
  }

  for (const key of updateKeys) {
    for (const pattern of GITHUB_PATTERNS) {
      const match = key.match(pattern);
      if (match) {
        return {
          owner: match[1],
          repo: match[2],
          sourceKey: key,
        };
      }
    }
  }

  return null;
}

/**
 * Get cache file path for a given owner/repo.
 * @param {string} owner
 * @param {string} repo
 * @returns {string}
 */
function getCachePath(owner, repo) {
  return path.join(CACHE_DIR, `github-${owner}-${repo}.json`);
}

/**
 * Read and parse cache file.
 * @param {string} cachePath
 * @returns {{data: object, cached_at: number} | null}
 */
function readCache(cachePath) {
  try {
    if (!fs.existsSync(cachePath)) {
      return null;
    }
    const content = fs.readFileSync(cachePath, 'utf-8');
    return JSON.parse(content);
  } catch (e) {
    return null;
  }
}

/**
 * Write data to cache file.
 * @param {string} cachePath
 * @param {object} data
 */
function writeCache(cachePath, data) {
  try {
    // Ensure cache directory exists
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    const cacheEntry = {
      data,
      cached_at: Date.now(),
    };
    fs.writeFileSync(cachePath, JSON.stringify(cacheEntry), 'utf-8');
  } catch (e) {
    // Silently fail on cache write errors
  }
}

/**
 * Custom error for rate limiting
 */
class RateLimitError extends Error {
  constructor(retryAfter) {
    super('GitHub API rate limit exceeded');
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

/**
 * Fetch latest release from GitHub API.
 * Uses file-based cache with 1 hour TTL.
 * @param {string} owner
 * @param {string} repo
 * @returns {Promise<{tag_name: string, name: string, html_url: string, assets: Array} | null>}
 */
async function fetchLatestRelease(owner, repo) {
  const cachePath = getCachePath(owner, repo);

  // Check cache first
  const cached = readCache(cachePath);
  if (cached && (Date.now() - cached.cached_at) < CACHE_TTL_MS) {
    return cached.data;
  }

  // Fetch from GitHub API
  const url = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'stardew-mod-kit',
      },
    });
  } catch (e) {
    // Network error - return null
    return null;
  }

  // Handle 404 - no releases
  if (response.status === 404) {
    return null;
  }

  // Handle rate limiting
  if (response.status === 403) {
    const retryAfter = response.headers.get('Retry-After');
    throw new RateLimitError(retryAfter ? parseInt(retryAfter, 10) : 3600);
  }

  // Handle other errors
  if (response.status !== 200) {
    return null;
  }

  const data = await response.json();

  // Extract required fields
  const release = {
    tag_name: data.tag_name,
    name: data.name,
    html_url: data.html_url,
    assets: data.assets || [],
  };

  // Cache successful response
  writeCache(cachePath, release);

  return release;
}

module.exports = {
  GITHUB_PATTERNS,
  detectGitHubSource,
  fetchLatestRelease,
  RateLimitError,
};