#!/usr/bin/env bash
# Normalise the freshly built AppImage name and write its checksum into dist/.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(node -p "require('$ROOT/package.json').version")"

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64) APPIMAGE_ARCH="amd64" ;;
  aarch64) APPIMAGE_ARCH="arm64" ;;
  *) APPIMAGE_ARCH="$ARCH" ;;
esac

SRC="$(find "$ROOT/dist" -maxdepth 1 -name '*.AppImage' -type f 2>/dev/null | head -n 1 || true)"
if [ -z "$SRC" ] || [ ! -f "$SRC" ]; then
  echo "ERROR: no AppImage found in $ROOT/dist" >&2
  exit 1
fi

DEST="$ROOT/dist/xPrivo_${VERSION}_${APPIMAGE_ARCH}.AppImage"
if [ "$SRC" != "$DEST" ]; then
  mv -f "$SRC" "$DEST"
fi
chmod +x "$DEST"
(cd "$ROOT/dist" && sha256sum "$(basename "$DEST")" > "$(basename "$DEST").sha256")

echo "==> AppImage: $DEST ($(du -h "$DEST" | cut -f1))"
echo "==> SHA-256: $(cut -d' ' -f1 "$DEST.sha256")"
