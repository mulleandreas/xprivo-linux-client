# Developer Guide — xprivo-linux-client

Minimal Electron wrapper around the live [xPrivo AI Chat](https://www.xprivo.com/) web app, bundled as an x86_64 AppImage. The upstream frontend is not embedded or modified.

## How it works

- `src/main.js` opens one secure `BrowserWindow` (1280×860, min 900×600, title `xPrivo - Private AI Chat`) at `https://www.xprivo.com/`.
- **Security:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, no preload, `webviewTag: false`. electron-builder normally adds `--no-sandbox` to the AppImage desktop entry; `build.appImage.executableArgs: []` in `package.json` overrides that so the Chromium sandbox stays enabled.
- **CORS:** hosted endpoints (`/v2/chat/completions`, `/searchengine/...`) are same-origin and work (hosted chat verified HTTP 200). Cross-origin hosts such as `api.xprivo.com` still need their own CORS headers.
- **Storage:** `userData` and `sessionData` are explicitly set to `~/.local/share/com.xprivo.ai` (`$XDG_DATA_HOME/com.xprivo.ai`). Cookies, localStorage, IndexedDB, cache and service workers live under the `https://www.xprivo.com` origin.
- **Microphone:** `session.defaultSession` handlers allow `media` only for audio-only requests (`details.mediaTypes` has `audio`, not `video`) from `https://xprivo.com` / `*.xprivo.com`. `getUserMedia({ audio: true })` is verified working. `clipboard-sanitized-write` and `fullscreen` are allowed for xPrivo origins; camera, screen capture, geolocation, notifications, MIDI, USB, etc. are denied.
- **Navigation:** `setWindowOpenHandler` and `will-navigate` / `will-redirect` keep the window on `https://*.xprivo.com`. Same-origin `window.open` navigates the main window; external `http`/`https`/`mailto`/`tel` links use `shell.openExternal`; other popups are denied.
- **UA / chrome:** `Electron/…` and app-name tokens are stripped from the UA; no app menu (`autoHideMenuBar`); title is fixed via `page-title-updated`.
- **Single instance:** `app.requestSingleInstanceLock()` focuses the existing window on relaunch.

## Layout

```
package.json, package-lock.json   # Electron + electron-builder config, AppImage build
src/main.js                       # window, storage, permissions, navigation
build/icon.png                    # 512×512 icon (from upstream logo)
scripts/                          # build-appimage.sh, collect-appimage.sh
README.md, DEVELOPMENT.md, LICENSE
dist/                             # build output (git-ignored)
```

Git-ignored: `node_modules/`, `dist/`.

## Dependencies

- **Build:** Node.js ≥ 22.12 + npm (tested Node 26.15.1, npm 11.21), Linux host (Debian 13 x86_64 tested). Electron 45 and AppImage tooling download automatically; no Rust/GTK dev packages needed.
- **Runtime:** x86_64 Linux (X11/Wayland), `xdg-open`, D-Bus, PipeWire/PulseAudio for microphone. AppImages need FUSE 2 (`libfuse2t64`); otherwise use `--appimage-extract-and-run`.

## Build & scripts

See [README.md](README.md) for the basic build/run commands.

| Command | Purpose |
|---|---|
| `npm start` / `npm run dev` | Run Electron from source (downloads Electron binary on first run). |
| `npm run build:appimage` (alias `appimage`) | `electron-builder --linux AppImage` then collect script; extra args pass to electron-builder. |
| `XPRIVO_DEBUG=1 npm start` | Log storage path, page load results and permission decisions. |

Output: `dist/xPrivo_5.0.0_amd64.AppImage` (~121 MB) + `.sha256`; electron-builder also leaves `dist/linux-unpacked/` and update metadata.

## Testing

Run `XPRIVO_DEBUG=1 npm start` or the built AppImage (`--appimage-extract-and-run` if FUSE is missing). Manual QA before release:

1. AppImage launches outside the repo; log shows `loaded https://www.xprivo.com/`.
2. Hosted chat streams a reply (no CORS error).
3. History/settings persist after relaunch.
4. Microphone permission is granted and voice capture works (or `getUserMedia({ audio: true })` succeeds).
5. External links open in the system browser; the window stays on xprivo.com.
6. File upload picker and exports/downloads work.
7. Second launch focuses the existing window.
8. Data appears under `~/.local/share/com.xprivo.ai`, not `~/.config/`.

No preload/IPC exists. For automated checks launch with `--remote-debugging-port=9222` and inspect the page target via CDP (page load, `navigator.permissions.query({name:'microphone'})`, `getUserMedia`, fetch status).

## Security & Chromium updates

Electron bundles Chromium, so the AppImage must be rebuilt for engine security fixes:

- Electron ships a major every ~8 weeks and supports the latest three majors (~6 months); patch releases carry Chromium security fixes.
- Update the `electron` devDependency regularly (and promptly for critical Chromium fixes), then publish a replacement.
- **No auto-update:** users must download new AppImages manually unless `electron-updater` or another channel is added.
- Live `xprivo.com` frontend changes need no app rebuild; only the wrapper/engine does.

### Updating Electron / Node

Update via npm — never hand-edit `package-lock.json`; commit `package.json` and `package-lock.json` together:

```bash
npm view electron version
npm view electron-builder version
npm install --save-dev electron@latest electron-builder@latest
npm ls electron electron-builder
npx electron --version
npm start
npm run build:appimage
```

Host Node.js (used for npm/electron-builder) is not in the lockfile; update it on the build machine if a new Electron requires a newer version, and optionally document it via `engines.node` in `package.json` (`npm install --package-lock-only` after changing it). Electron bundles its own Node runtime, updated automatically with Electron.

## Customisation

- **Home URL / window:** constants and `BrowserWindow` options at the top of `src/main.js`.
- **Storage path:** `APP_ID` (`com.xprivo.ai`) in `configureStorage()`.
- **Permissions:** `installPermissionHandlers()` in `src/main.js`.
- **Identity/icon:** `package.json` (`name`, `productName`, `desktopName`, `license`, `build.appId`, `build.linux`).
- **Version:** `package.json` `version` (currently `5.0.0`; no automatic sync script).

## Troubleshooting

| Symptom | Fix |
|---|---|
| `libfuse.so.2` error | Install `libfuse2t64`/`libfuse2` or run `./xPrivo_*.AppImage --appimage-extract-and-run`. |
| Chromium sandbox error | AppImage relies on unprivileged user namespaces (setuid `chrome-sandbox` cannot be preserved). Enable them on the host; `--no-sandbox` is diagnostic only and weakens security. |
| `libva` / VA-API errors | Usually harmless GPU-driver noise in VMs/remote desktops. |
| Blank page / bot challenge | Check network and `XPRIVO_DEBUG=1` logs; the Chrome UA avoids embedded-browser blocks. |
| Microphone not granted/device missing | Check for `granted microphone permission https://www.xprivo.com/` with `XPRIVO_DEBUG=1`; verify PipeWire/PulseAudio and input device. |
| External link opens in-app | Only `https://*.xprivo.com` is in-window; other URLs use `shell.openExternal`. |
| Clean reset | `rm -rf ~/.local/share/com.xprivo.ai`. |

## Runtime, release & license

- **Artifact:** `dist/xPrivo_5.0.0_amd64.AppImage` (~121 MB) + `.sha256`. Desktop entry: `Name=xPrivo Chat`, `Categories=Utility;`, `StartupWMClass=xprivo-linux-client`, icon `xprivo-linux-client`.
- **Release flow:** update `electron`/`electron-builder` → `npm install` → `npm run build:appimage` → run QA checklist against the AppImage outside the repo → tag and attach AppImage + `.sha256`.
- **License:** AGPL-3.0-or-later (`LICENSE`), matching xPrivo. "xPrivo" and its logo identify the packaged service.
- **Limitations:** single window; non-xPrivo popups/checkout/print windows open externally or are denied; no chat migration; no tray/global shortcuts/native menu; scripts target x86_64.
