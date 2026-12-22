# xprivo-linux-client

> **Note:** This project is developed together with AI tools (AI-assisted development). Changes are reviewed and tested by the maintainers before release.

> **Disclaimer:** This is an unofficial project. The author is not associated with xPrivo in any way.

Minimal **Electron** desktop wrapper for [xPrivo AI Chat](https://www.xprivo.com/), packaged as a single-file AppImage.

The app is a dedicated Chromium browser window that loads `https://www.xprivo.com/` directly. Because the frontend runs from its own origin, hosted API requests are same-origin. External links open in the system browser, and microphone access is enabled for xPrivo's voice features.

## Build and run

**No prebuilt AppImage is distributed** — this repository only provides the source and build script.

Requires Node.js ≥ 22.12 with npm and network access (Electron and electron-builder download their runtimes on first use).

```bash
npm install
npm run build:appimage
chmod +x dist/xPrivo_5.0.0_amd64.AppImage
./dist/xPrivo_5.0.0_amd64.AppImage
```

- Output: `dist/xPrivo_5.0.0_amd64.AppImage` (+ `.sha256`, ~121 MB)
- Requires an x86_64 Linux desktop (X11 or Wayland), `xdg-open`, and a working audio stack (PipeWire/PulseAudio) for microphone input.
- No installation needed. Chats and settings are stored locally under `~/.local/share/com.xprivo.ai`.

See [DEVELOPMENT.md](DEVELOPMENT.md) for architecture, permissions, security updates, testing and troubleshooting.

## License

AGPL-3.0-or-later. xPrivo is © its authors and licensed under AGPL-3.0-or-later (see `LICENSE`). The app icon is derived from the upstream xPrivo logo.
