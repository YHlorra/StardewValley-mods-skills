#!/bin/bash
set -e

echo "=== StardewValley-mods-skills init ==="

echo "=== Installing dependencies ==="
cd scripts && npm install

echo "=== CLI smoke test ==="
node bin/cli.js --help

echo "=== Verification complete ==="