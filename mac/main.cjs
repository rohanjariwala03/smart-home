// Kestrel for Mac. Serves the Expo web build (mac/web, from `npm run build`) at app://kestrel and shows it in a window
// and in a menu bar popover. Secrets are encrypted with the macOS Keychain via safeStorage.
const { app, BrowserWindow, Menu, dialog, Tray, ipcMain, nativeImage, nativeTheme, net, protocol, safeStorage, shell, screen } = require('electron');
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

ipcMain.on('mas', (e) => (e.returnValue = !!process.mas));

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

// ---- Windows (the same shell runs on Windows: a normal title bar, and the tray instead of the menu bar) ----
const WIN = process.platform === 'win32';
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
    ...(WIN ? { icon: ICON, autoHideMenuBar: true } : { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 18 } }),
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
  // Under the Mac menu bar; above the Windows taskbar (usually at the bottom).
  const below = b.y < area.y + area.height / 2;
  pop.setPosition(x, below ? area.y + 4 : area.y + area.height - 684);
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

  // The Mac menu bar draws a black template icon in its own colour; the Windows tray shows the app icon.
  const img = WIN
    ? nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 })
    : nativeImage.createFromPath(path.join(__dirname, 'trayTemplate.png'));
  if (!WIN) img.setTemplateImage(true);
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
  if (!process.mas && app.isPackaged) void checkForUpdate();
});

// One Kestrel at a time: opening it again shows the window that's already running.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => app.isReady() && showMain());
if (WIN) app.setAppUserModelId('com.rohanjariwala.kestrel.windows'); // Windows shows notifications only with this

// The website build has no App Store to update it: once a launch, offer the newest mac-* (or windows-*) GitHub release.
async function checkForUpdate() {
  const tag = WIN ? 'windows-' : 'mac-';
  try {
    const res = await net.fetch('https://api.github.com/repos/rohanjariwala03/smart-home/releases?per_page=30');
    const latest = (await res.json()).find((r) => r.tag_name?.startsWith(tag) && !r.draft && !r.prerelease);
    const v = latest?.tag_name.slice(tag.length);
    const newer = v && v.localeCompare(app.getVersion(), undefined, { numeric: true }) > 0;
    if (!newer) return;
    const { response } = await dialog.showMessageBox({
      message: `Kestrel ${v} is out`,
      detail: `You have ${app.getVersion()}. ${WIN ? 'Download the new installer and run it.' : 'Download the new version, then drag it into Applications to replace this one.'}`,
      buttons: ['Download', 'Later'],
      defaultId: 0,
    });
    if (response === 0) shell.openExternal(latest.html_url);
  } catch {} // offline: ask next launch
}

app.on('activate', showMain);
// Closing the window keeps Kestrel in the menu bar; Quit (⌘Q or the menu bar icon's menu) ends it.
app.on('window-all-closed', () => {});
