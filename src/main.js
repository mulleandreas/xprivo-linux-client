'use strict';

const { app, BrowserWindow, Menu, session, shell } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_ID = 'com.xprivo.ai';
const APP_NAME = 'xPrivo';
const HOME_URL = 'https://www.xprivo.com/';
const WINDOW_TITLE = 'xPrivo - Private AI Chat';

const EXTERNAL_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

// Permissions that are harmless for the xPrivo web app and are not granted by
// the microphone-specific path below.
const ALLOWED_NON_MEDIA_PERMISSIONS = new Set([
  'clipboard-sanitized-write', // Copy buttons in chat
  'fullscreen'
]);

const debugEnabled = Boolean(process.env.XPRIVO_DEBUG);
function debug(...args) {
  if (debugEnabled) console.log('[xprivo-desktop]', ...args);
}

/* ---------------------------------------------------------------------- *
 * Storage: keep the Chromium profile in the standard XDG data directory.
 * ---------------------------------------------------------------------- */
function configureStorage() {
  const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  const userData = path.join(dataHome, APP_ID);
  fs.mkdirSync(userData, { recursive: true });
  app.setPath('userData', userData);
  // Keep Chromium's network/cache/session data under the same directory too.
  app.setPath('sessionData', userData);
  return userData;
}

const USER_DATA_DIR = configureStorage();

/* ---------------------------------------------------------------------- *
 * URL policy: stay on xprivo.com, hand everything else to the system.
 * ---------------------------------------------------------------------- */
function isXprivoUrl(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  return url.hostname === 'xprivo.com' || url.hostname.endsWith('.xprivo.com');
}

function openExternal(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    return;
  }
  if (!EXTERNAL_SCHEMES.has(url.protocol)) return;
  shell.openExternal(url.href).catch((err) => {
    console.error(`[xprivo-desktop] failed to open external URL ${url.href}: ${err.message}`);
  });
}

/* ---------------------------------------------------------------------- *
 * Permissions: allow microphone capture only for xprivo.com origins.
 * ---------------------------------------------------------------------- */
function isXprivoOrigin(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'xprivo.com' || url.hostname.endsWith('.xprivo.com'))
    );
  } catch {
    return false;
  }
}

function permissionRequester(webContents, originOrUrl, details) {
  return (
    (details && details.requestingUrl) ||
    (details && details.securityOrigin) ||
    originOrUrl ||
    (webContents && !webContents.isDestroyed() && webContents.getURL()) ||
    ''
  );
}

function isMicrophoneOnlyRequest(details) {
  const types = details && Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
  return types.includes('audio') && !types.includes('video');
}

function installPermissionHandlers(ses) {
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requester = permissionRequester(webContents, '', details);
    if (!isXprivoOrigin(requester)) {
      debug('denied permission', permission, 'from', requester);
      return callback(false);
    }

    if (permission === 'media') {
      const allowed = isMicrophoneOnlyRequest(details);
      debug(allowed ? 'granted microphone permission' : 'denied non-audio media permission', requester);
      return callback(allowed);
    }

    if (ALLOWED_NON_MEDIA_PERMISSIONS.has(permission)) {
      return callback(true);
    }

    debug('denied permission', permission, 'from', requester);
    return callback(false);
  });

  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const requester = permissionRequester(webContents, requestingOrigin, details);
    if (!isXprivoOrigin(requester)) return false;

    if (permission === 'media') {
      return Boolean(details && details.mediaType === 'audio');
    }
    if (permission === 'audioCapture') return true;
    if (permission === 'videoCapture') return false;

    return ALLOWED_NON_MEDIA_PERMISSIONS.has(permission);
  });
}

/* ---------------------------------------------------------------------- *
 * Window
 * ---------------------------------------------------------------------- */
let mainWindow = null;

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    center: true,
    show: false,
    title: WINDOW_TITLE,
    icon: iconPath,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: true
    }
  });

  // Keep the desktop window title stable even if the page changes its title.
  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault();
    mainWindow.setTitle(WINDOW_TITLE);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const webContents = mainWindow.webContents;

  // Links that attempt to open a new window either navigate the app window
  // (same xPrivo origin) or open in the system browser (everything else).
  webContents.setWindowOpenHandler(({ url }) => {
    if (isXprivoUrl(url)) {
      if (!mainWindow.isDestroyed()) mainWindow.loadURL(url);
    } else {
      openExternal(url);
    }
    return { action: 'deny' };
  });

  webContents.on('will-navigate', (event, url) => {
    if (isXprivoUrl(url)) return;
    event.preventDefault();
    openExternal(url);
  });

  webContents.on('will-redirect', (event, url) => {
    if (isXprivoUrl(url)) return;
    event.preventDefault();
    openExternal(url);
  });

  webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  webContents.on('did-finish-load', () => {
    debug(`loaded ${webContents.getURL()}`);
  });

  webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return; // -3 = aborted navigation
    console.error(
      `[xprivo-desktop] failed to load ${validatedURL}: ${errorDescription} (${errorCode})`
    );
  });

  webContents.on('render-process-gone', (_event, details) => {
    console.error(`[xprivo-desktop] renderer process gone: ${details.reason} (${details.exitCode})`);
  });

  mainWindow.loadURL(HOME_URL);
}

/* ---------------------------------------------------------------------- *
 * App lifecycle
 * ---------------------------------------------------------------------- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    // Present as a regular Chromium browser rather than advertising Electron
    // in the user agent; this avoids unnecessary embedded-browser blocks.
    const fallbackUA = app.userAgentFallback || '';
    const browserUA = fallbackUA
      .replace(/\s+Electron\/\S+/g, '')
      .replace(/\s+xprivo-linux-client\/\S+/g, '')
      .replace(/\s+xPrivo\/\S+/g, '');
    if (browserUA) {
      app.userAgentFallback = browserUA;
      session.defaultSession.setUserAgent(browserUA);
    }

    Menu.setApplicationMenu(null);
    installPermissionHandlers(session.defaultSession);
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  debug(`userData directory: ${USER_DATA_DIR}`);
}
