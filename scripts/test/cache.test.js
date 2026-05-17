const fs = require('fs');
const path = require('path');
const os = require('os');
const { loadCache, saveCache, diff } = require('../src/cache');

let tmpDir;
function tmpPath(name) {
  return path.join(tmpDir, name);
}

function randomTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cache-test-'));
}

// Test 1: loadCache returns null when file does not exist
{
  tmpDir = randomTmp();
  const result = loadCache(tmpPath('nonexistent.json'));
  if (result !== null) {
    console.error('FAIL Test 1: loadCache should return null for missing file');
    process.exit(1);
  }
  console.log('PASS Test 1: loadCache returns null for missing file');
}

// Test 2: saveCache and loadCache round-trip
{
  tmpDir = randomTmp();
  const data = { scanned_at: '2024-01-01', mods: [{ id: 'a', version: '1.0' }] };
  const fp = tmpPath('cache.json');
  saveCache(fp, data);
  if (!fs.existsSync(fp)) {
    console.error('FAIL Test 2: saveCache should create the file');
    process.exit(1);
  }
  const loaded = loadCache(fp);
  if (loaded.scanned_at !== '2024-01-01' || loaded.mods[0].id !== 'a') {
    console.error('FAIL Test 2: loadCache should return saved data');
    process.exit(1);
  }
  console.log('PASS Test 2: saveCache and loadCache round-trip');
}

// Test 3: diff detects new mods
{
  const oldMods = [{ id: 'a', version: '1.0' }];
  const currentMods = [
    { id: 'a', version: '1.0' },
    { id: 'b', version: '1.0' },
  ];
  const result = diff(oldMods, currentMods);
  if (result.new.length !== 1 || result.new[0].id !== 'b') {
    console.error('FAIL Test 3: expected 1 new mod (b)');
    process.exit(1);
  }
  if (result.updated.length !== 0 || result.removed.length !== 0) {
    console.error('FAIL Test 3: expected 0 updated and 0 removed');
    process.exit(1);
  }
  console.log('PASS Test 3: diff detects new mods');
}

// Test 4: diff detects updated mods (same id, different version)
{
  const oldMods = [{ id: 'a', version: '1.0' }];
  const currentMods = [{ id: 'a', version: '2.0' }];
  const result = diff(oldMods, currentMods);
  if (result.updated.length !== 1 || result.updated[0].id !== 'a') {
    console.error('FAIL Test 4: expected 1 updated mod (a)');
    process.exit(1);
  }
  if (result.new.length !== 0 || result.removed.length !== 0) {
    console.error('FAIL Test 4: expected 0 new and 0 removed');
    process.exit(1);
  }
  console.log('PASS Test 4: diff detects updated mods');
}

// Test 5: diff detects removed mods
{
  const oldMods = [
    { id: 'a', version: '1.0' },
    { id: 'b', version: '1.0' },
  ];
  const currentMods = [{ id: 'a', version: '1.0' }];
  const result = diff(oldMods, currentMods);
  if (result.removed.length !== 1 || result.removed[0].id !== 'b') {
    console.error('FAIL Test 5: expected 1 removed mod (b)');
    process.exit(1);
  }
  if (result.new.length !== 0 || result.updated.length !== 0) {
    console.error('FAIL Test 5: expected 0 new and 0 updated');
    process.exit(1);
  }
  console.log('PASS Test 5: diff detects removed mods');
}

console.log('\nAll 5 tests passed.');
