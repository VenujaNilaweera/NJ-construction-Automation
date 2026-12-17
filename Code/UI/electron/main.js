// Electron main process: hosts the Next.js static export (out/) in a frameless desktop window.
//   npm run app           -> builds the UI, then opens it from out/ (production mode)
//   npm run electron:dev  -> opens the running dev server (http://localhost:3000) with hot reload
const { app, BrowserWindow, ipcMain, protocol, net, shell, Tray, Menu } = require('electron');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const DEV = process.argv.includes('--dev');
const BACKEND_DIR = path.join(__dirname, '..', '..', 'Backend');
const OWNER_KEY = crypto.randomBytes(24).toString('hex'); // lets only this app stop the server it started
const ICON = path.join(__dirname, 'dimo-bms.ico');
const LOGO = path.join(__dirname, 'dimo-bms.png'); // the large picture of an alarm message
const APP_ID = 'com.dimo.njautomation.bms';
const APP_NAME = 'NJ Building Management System';
let mainWindow;
let tray;
let quitting = false;
let server; // the Python server, when this app started it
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

function createWindow(visible) {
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
      backgroundThrottling: false, // alarms keep sounding while the window is in the tray
      sandbox: true,
    },
  });

  if (visible) win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // Closing the window closes the app and stops the server with it (see 'window-all-closed').
  win.on('closed', () => { if (mainWindow === win) mainWindow = null; });
  win.on('query-session-end', () => { quitting = true; }); // never hold up a Windows shutdown
  win.on('session-end', () => { quitting = true; });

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
// "Open folder" after making the phone file: shows that one file in Explorer, nothing else.
ipcMain.on('app:show-phone-file', (_e, file) => {
  if (typeof file === 'string' && path.basename(file) === 'nj-phone.njkey' && fs.existsSync(file)) shell.showItemInFolder(path.normalize(file));
});
// The UI calls this after an admin typed the PIN and the server accepted it.
ipcMain.on('app:quit', () => { quitting = true; app.quit(); });

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) { mainWindow = createWindow(true); return; }
  if (!mainWindow.isVisible()) mainWindow.maximize();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/**
 * Alarms for someone who is not looking at the app (minimised or behind other windows): a Windows
 * message appears. Clicking it opens the app. Nothing is shown while the app is in front, because the screen itself
 * shows the alarm there. The server is asked every few seconds, and only while the PLC is really sending.
 */
const API = 'http://127.0.0.1:8000';
const seenAlarms = new Set();
/** What each alarm means, in one plain sentence. */
const MEANING = {
  tank: 'The overhead tank water is below the minimum level.',
  sump: 'The water sump is below the minimum level.',
  pump: 'The water pump has tripped. Check the motor.',
  solar: 'The solar meter gives no reading.',
  temp: 'The server room temperature is too high.',
};
const inFront = () => !!mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized() && mainWindow.isFocused();

async function watchAlarms() {
  try {
    const get = async (p) => (await fetch(API + p, { signal: AbortSignal.timeout(3000) })).json();
    if (!(await get('/api/system/status')).plcOnline) return;
    const active = (await get('/api/alarms')).filter((a) => a.active);
    const fresh = active.filter((a) => !seenAlarms.has(a.id));
    seenAlarms.clear(); active.forEach((a) => seenAlarms.add(a.id));
    if (fresh.length && !inFront()) {
      const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      tray.displayBalloon({
        iconType: 'custom',
        icon: LOGO,
        largeIcon: true,
        title: fresh.length === 1 ? fresh[0].name : `${fresh.length} new alarms`,
        content: `${fresh.length === 1 ? MEANING[fresh[0].id] ?? fresh[0].source : fresh.map((a) => a.name).join(', ')}\nSince ${time}. Click to open.`,
      });
    }
  } catch { /* the server is busy or shutting down: try again */ }
}

function createTray() {
  tray = new Tray(ICON);
  tray.setToolTip('NJ BMS');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open NJ BMS', click: showWindow },
    { type: 'separator' },
    { label: 'Close NJ BMS', click: () => app.quit() },
  ]));
  tray.on('click', showWindow);
  tray.on('balloon-click', showWindow); // the Windows message of an alarm
}

/** True when the server on this PC answers. */
const serverAnswers = () => fetch(`${API}/api/system/status`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);

/** Start the Python server, without a window. It writes to Backend/backend.log. */
function startServer() {
  fs.rmSync(path.join(BACKEND_DIR, 'stop.flag'), { force: true });
  const log = fs.openSync(path.join(BACKEND_DIR, 'backend.log'), 'a');
  server = spawn(path.join(BACKEND_DIR, '.venv', 'Scripts', 'python.exe'),
    ['-m', 'uvicorn', 'app.main:app', '--port', '8000', '--no-access-log', '--no-use-colors', '--timeout-graceful-shutdown', '3'],
    { cwd: BACKEND_DIR, windowsHide: true, stdio: ['ignore', log, log], env: { ...process.env, NJ_OWNER_KEY: OWNER_KEY } });
  fs.closeSync(log);
  server.on('error', (error) => console.error('Could not start the server:', error.message));
  server.on('exit', () => {
    server = undefined;
    // Stopped by itself (the developer's "Restart server", or a crash): start it again. An admin's shut down leaves stop.flag.
    if (!quitting && !fs.existsSync(path.join(BACKEND_DIR, 'stop.flag'))) setTimeout(() => { if (!quitting && !server) startServer(); }, 2000);
  });
}

/** Ask our server to stop cleanly; if it has not gone after 8 seconds, end it. */
async function stopServer() {
  const child = server;
  if (!child) return;
  const gone = new Promise((done) => child.once('exit', done));
  // Closed soon after opening, the server may still be starting: ask again until it takes the request.
  const ask = () => fetch(`${API}/api/system/app-closed`, { method: 'POST', headers: { 'X-Owner-Key': OWNER_KEY }, signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
  for (let i = 0; i < 24 && child.exitCode === null && !(await ask()); i++) await new Promise((done) => setTimeout(done, 500));
  await Promise.race([gone, new Promise((done) => setTimeout(done, 8000))]);
  if (child.exitCode === null) child.kill();
}

// Quitting waits for the server to stop first.
app.on('before-quit', (event) => {
  quitting = true;
  if (!server) return;
  event.preventDefault();
  stopServer().finally(() => { server = undefined; app.quit(); });
});

// One app only: starting it again just opens the window that is already there.
const first = app.requestSingleInstanceLock();
if (!first) app.quit();
app.on('second-instance', showWindow);

if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

/** Windows shows this name and logo above our messages. Without it, it shows the bare id. (Per user, no admin rights.) */
function registerWithWindows() {
  if (process.platform !== 'win32') return;
  const key = `HKCU\\Software\\Classes\\AppUserModelId\\${APP_ID}`;
  for (const [name, value] of [['DisplayName', APP_NAME], ['IconUri', LOGO]]) {
    execFile('reg', ['add', key, '/v', name, '/t', 'REG_SZ', '/d', value, '/f'], { windowsHide: true }, (error) => {
      if (error) console.error('Could not register the app name with Windows:', error.message);
    });
  }
}

// The alarm chime must play without a prior click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
  if (!first) return;
  registerWithWindows();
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
  serverAnswers().then((running) => { if (!running && !quitting) startServer(); });
  mainWindow = createWindow(true);
  createTray();
  setInterval(watchAlarms, 5000);
  app.on('activate', showWindow);
});

// Nothing runs in the background: closing the window closes the app and its server.
app.on('window-all-closed', () => app.quit());
