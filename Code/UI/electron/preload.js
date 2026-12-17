// Preload bridge: exposes only the window controls the UI needs (typed in src/lib/desktop.d.ts).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('njDesktop', {
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'), // hides to the tray
  quit: () => ipcRenderer.send('app:quit'),
  showPhoneFile: (file) => ipcRenderer.send('app:show-phone-file', file),
  /** Called when "Shut down server" is chosen in the tray. Returns a function that stops listening. */
  onAskShutdown: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('app:ask-shutdown', listener);
    return () => ipcRenderer.removeListener('app:ask-shutdown', listener);
  },
});
