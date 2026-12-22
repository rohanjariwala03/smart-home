// Kestrel for Mac. Serves the Expo web build (mac/web, from `npm run build`) at app://kestrel and shows it in a window
// and in a menu bar popover. Secrets are encrypted with the macOS Keychain via safeStorage.
const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, nativeTheme, net, protocol, safeStorage, shell, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const WEB = path.join(__dirname, 'web');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// ---- Keychain-encrypted key/value store (expo-secure-store on Mac) ----
const vaultFile = () => path.join(app.getPath('userData'), 'vault.json');
let vault;
const load = () => {
  if (vault) return vault;
  try {
    vault = JSON.parse(fs.readFileSync(vaultFile(), 'utf8'));
  } catch {
    vault = {};
  }
  return vault;
};
const save = () => fs.writeFileSync(vaultFile(), JSON.stringify(vault), { mode: 0o600 });
ipcMain.handle('vault:get', (_e, k) => {
  const v = load()[k];
  return v === undefined ? null : safeStorage.decryptString(Buffer.from(v, 'base64'));
});
ipcMain.handle('vault:set', (_e, k, v) => {
  load()[k] = safeStorage.encryptString(String(v)).toString('base64');
  save();
});
ipcMain.handle('vault:del', (_e, k) => {
  delete load()[k];
  save();
});

ipcMain.handle('theme', (_e, v) => {
  nativeTheme.themeSource = v === 'light' || v === 'dark' ? v : 'system';
});

// ---- "Sign in with Home Assistant": its login page in a window; resolves with the smarthome://auth address ----
ipcMain.handle('sign-in', (e, page, redirect) =>
  new Promise((resolve) => {
    const win = new BrowserWindow({
      width: 480,
      height: 720,
      parent: BrowserWindow.fromWebContents(e.sender) ?? undefined,
      modal: true,
      title: 'Sign in to Home Assistant',
      webPreferences: { partition: `signin-${Date.now()}` }, // fresh cookies every time, like iOS's ephemeral session
    });
    let done = false;
    const finish = (url) => {
      if (done) return;
      done = true;
      resolve(url);
      if (!win.isDestroyed()) win.close();
    };
    const catchRedirect = (ev, url) => {
      if (!url.startsWith(redirect)) return;
      ev.preventDefault();
      finish(url);
    };
    win.webContents.on('will-redirect', catchRedirect);
    win.webContents.on('will-navigate', catchRedirect);
    win.on('closed', () => finish(undefined));
    win.loadURL(page);
  }),
);

// ---- Windows ----
const ICON = path.join(__dirname, 'icon.png');
const prefs = {
  preload: path.join(__dirname, 'preload.cjs'),
  // Home Assistant is usually plain http on the home network and doesn't send CORS headers for other origins, so
  // the page (only ever our own bundled app://kestrel) is allowed to call it directly.
  webSecurity: false,
};

function openLinksInBrowser(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

let main;
function showMain() {
  if (main && !main.isDestroyed()) return main.show();
  main = new BrowserWindow({
    width: 1180,
    height: 800,
    minWidth: 420,
    minHeight: 560,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0F1114' : '#F2F2F7',
    webPreferences: prefs,
  });
  openLinksInBrowser(main);
  // Closing hides the window instead, so Kestrel stays connected and keeps showing alerts (src/push.web.tsx).
  main.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    main.hide();
  });
  main.loadURL('app://kestrel/');
}
let quitting = false;
app.on('before-quit', () => (quitting = true));

// Menu bar: a small window with Home (favourites, scenes, cameras) that drops down under the icon.
let tray, pop;
function togglePopover() {
  if (pop && !pop.isDestroyed() && pop.isVisible()) return pop.hide();
  if (!pop || pop.isDestroyed()) {
    pop = new BrowserWindow({
      width: 480,
      height: 680,
      show: false,
      frame: false,
      resizable: false,
      movable: false,
      fullscreenable: false,
      skipTaskbar: true,
      vibrancy: 'popover',
      webPreferences: prefs,
    });
    openLinksInBrowser(pop);
    pop.on('blur', () => pop.hide());
    pop.loadURL('app://kestrel/');
  }
  const b = tray.getBounds();
  const area = screen.getDisplayNearestPoint({ x: b.x, y: b.y }).workArea;
  const x = Math.min(Math.max(Math.round(b.x + b.width / 2 - 240), area.x + 8), area.x + area.width - 488);
  pop.setPosition(x, area.y + 4);
  pop.show();
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const file = path.join(WEB, rel);
    // Expo Router's single-page build: any path that isn't a file is a screen, served by index.html.
    const real = file.startsWith(WEB) && fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(WEB, 'index.html');
    return net.fetch(pathToFileURL(real).toString());
  });

  const img = nativeImage.createFromPath(path.join(__dirname, 'trayTemplate.png'));
  img.setTemplateImage(true);
  tray = new Tray(img);
  tray.setToolTip('Kestrel');
  tray.on('click', togglePopover);
  tray.on('right-click', () =>
    tray.popUpContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open Kestrel', click: showMain },
        { type: 'separator' },
        { label: 'Quit Kestrel', role: 'quit' },
      ]),
    ),
  );

  if (fs.existsSync(ICON)) app.dock?.setIcon(ICON);
  showMain();
});

app.on('activate', showMain);
// Closing the window keeps Kestrel in the menu bar; Quit (⌘Q or the menu bar icon's menu) ends it.
app.on('window-all-closed', () => {});
