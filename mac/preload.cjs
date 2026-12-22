// The bridge the web build uses on Mac (see src/web/*.ts, src/appearance.ts and src/sign-in.ts).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kestrelVault', {
  get: (k) => ipcRenderer.invoke('vault:get', k),
  set: (k, v) => ipcRenderer.invoke('vault:set', k, v),
  del: (k) => ipcRenderer.invoke('vault:del', k),
});
contextBridge.exposeInMainWorld('kestrel', {
  mas: ipcRenderer.sendSync('mas'), // Mac App Store build, vs the website's (src/pro.tsx)
  platform: process.platform, // 'darwin' or 'win32' (src/constants/theme.ts)
  theme: (v) => ipcRenderer.invoke('theme', v),
  signIn: (page, redirect) => ipcRenderer.invoke('sign-in', page, redirect),
});
