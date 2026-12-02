// Electron main process: hosts the Next.js static export (out/) in a frameless desktop window.
//   npm run app           -> builds the UI, then opens it from out/ (production mode)
//   npm run electron:dev  -> opens the running dev server (http://localhost:3000) with hot reload
const { app, BrowserWindow, ipcMain, protocol, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const DEV = process.argv.includes('--dev');
const DEV_URL = 'http://localhost:3000';
const OUT_DIR = path.join(__dirname, '..', 'out');
const APP_ORIGIN = 'app://ui';

// The static export uses root-absolute paths (/_next/..., /images/...), which break under file://.
// Serving out/ through a custom "app://" scheme makes those paths resolve inside out/ unchanged.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

/** Map an app://ui/<path> request to a file inside out/ (route folders -> their index.html). */
function resolveOutFile(urlPath) {
  const rel = decodeURIComponent(urlPath).replace(/^\/+/, '');
  const target = path.normalize(path.join(OUT_DIR, rel));
  if (!target.startsWith(OUT_DIR)) return null; // block path traversal outside out/
  const candidates = [target, path.join(target, 'index.html'), `${target}.html`];
  return candidates.find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    frame: false, // the UI draws its own title bar (TitleBar.tsx)
    show: false,
    icon: process.platform === 'win32' ? path.join(__dirname, 'dimo-bms.ico') : undefined,
    backgroundColor: '#0E1521', // matches --bg (dark) so there is no white flash on start
    title: 'NJ Consultants — Building Management System',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => { win.maximize(); win.show(); });

  // Keep the window on the app: open external links in the system browser, block other navigation.
  const allowed = DEV ? DEV_URL : APP_ORIGIN;
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(allowed)) e.preventDefault(); });

  win.loadURL(DEV ? DEV_URL : `${APP_ORIGIN}/`);
  return win;
}

// Window controls requested by the UI through the preload bridge (window.njDesktop).
ipcMain.on('window:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.on('window:toggle-maximize', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) (w.isMaximized() ? w.unmaximize() : w.maximize());
});
ipcMain.on('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());

if (process.platform === 'win32') app.setAppUserModelId('com.dimo.njautomation.bms');

// The alarm chime must play without a prior click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
  if (!DEV) {
    if (!fs.existsSync(path.join(OUT_DIR, 'index.html'))) {
      console.error('out/index.html not found. Run "npm run build" first (or use "npm run app").');
      app.quit();
      return;
    }
    protocol.handle('app', (request) => {
      const file = resolveOutFile(new URL(request.url).pathname);
      if (!file) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
  }
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
