// Preload bridge: exposes only the window controls the UI needs (typed in src/lib/desktop.d.ts).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('njDesktop', {
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
});
