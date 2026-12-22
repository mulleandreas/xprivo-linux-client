#!/usr/bin/env bash
# Build the xPrivo Electron wrapper and bundle it as an AppImage.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -x "$ROOT/node_modules/.bin/electron-builder" ]; then
  echo "==> Installing wrapper tooling (npm install)"
  npm install --no-audit --no-fund
fi

echo "==> Building Electron AppImage"
npx electron-builder --linux AppImage "$@"

bash "$ROOT/scripts/collect-appimage.sh"
