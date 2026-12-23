const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');

const REPO = 'JUSTJINX-afk/mixbox-studio';
const SITE = 'https://justjinx-afk.github.io/mixbox-studio/#download';

// Turn "v1.2.3" or "1.2.3-beta" into [1,2,3] for comparing. Ignores any suffix.
function parseVer(v) {
  const m = String(v || '').replace(/^v/i, '').match(/\d+(?:\.\d+){0,2}/);
  const p = (m ? m[0] : '0').split('.').map(n => parseInt(n, 10) || 0);
  return [p[0] || 0, p[1] || 0, p[2] || 0];
}
function isNewer(a, b) { // is a newer than b?
  const x = parseVer(a), y = parseVer(b);
  for (let i = 0; i < 3; i++) { if (x[i] > y[i]) return true; if (x[i] < y[i]) return false; }
  return false;
}

// Ask GitHub for the newest release. Never sends any personal info — just a plain request.
function fetchLatest() {
  return new Promise((resolve, reject) => {
    const req = https.get(
      { host: 'api.github.com', path: `/repos/${REPO}/releases/latest`, headers: { 'User-Agent': 'Mixbox-Studio', 'Accept': 'application/vnd.github+json' } },
      res => {
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
        let data = ''; res.on('data', c => data += c);
        res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
      }
    );
    req.on('error', reject);
    req.setTimeout(8000, () => req.destroy(new Error('timeout')));
  });
}

let checking = false;
async function checkForUpdates(manual) {
  if (checking) return; checking = true;
  try {
    const rel = await fetchLatest();
    const latest = rel.tag_name || rel.name || '';
    if (isNewer(latest, app.getVersion())) {
      const r = await dialog.showMessageBox(win, {
        type: 'info',
        title: 'Update available',
        message: `Mixbox Studio ${latest.replace(/^v/i, '')} is available.`,
        detail: `You have ${app.getVersion()}. The new version includes the latest fixes and the Digital Node sample pack.`,
        buttons: ['Download', "What's new", 'Later'],
        defaultId: 0, cancelId: 2
      });
      if (r.response === 0) shell.openExternal(SITE);
      else if (r.response === 1) shell.openExternal(rel.html_url || `https://github.com/${REPO}/releases`);
    } else if (manual) {
      dialog.showMessageBox(win, { type: 'info', title: 'Up to date', message: "You're on the latest version.", detail: `Mixbox Studio ${app.getVersion()}.`, buttons: ['OK'] });
    }
  } catch (e) {
    // Offline or GitHub unreachable: stay quiet on the automatic check, explain on a manual one.
    if (manual) dialog.showMessageBox(win, { type: 'warning', title: 'Could not check', message: "Couldn't check for updates.", detail: 'You may be offline. You can always download the latest version from the website.', buttons: ['Open website', 'OK'], defaultId: 1 })
      .then(r => { if (r.response === 0) shell.openExternal(SITE); });
  } finally { checking = false; }
}

let win;
// The Digital Node sample pack ships next to the app (extraResources) when packaged.
const SAMPLE_DIR = app.isPackaged ? path.join(process.resourcesPath, 'Digital Node') : path.join(__dirname, 'samples', 'Digital Node');

function wavSeconds(file) {
  try {
    const fd = fs.openSync(file, 'r'), h = Buffer.alloc(44); fs.readSync(fd, h, 0, 44, 0); fs.closeSync(fd);
    const ch = h.readUInt16LE(22), sr = h.readUInt32LE(24), bits = h.readUInt16LE(34), size = fs.statSync(file).size - 44;
    return size / (sr * ch * bits / 8);
  } catch { return 0; }
}
function listSamples() {
  if (!fs.existsSync(SAMPLE_DIR)) return { dir: SAMPLE_DIR, items: [] };
  const items = [];
  for (const folder of fs.readdirSync(SAMPLE_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort())
    for (const f of fs.readdirSync(path.join(SAMPLE_DIR, folder)).filter(f => /\.wav$/i.test(f)).sort())
      items.push({ rel: folder + '/' + f, folder, name: f.replace(/\.wav$/i, ''), sec: wavSeconds(path.join(SAMPLE_DIR, folder, f)) });
  return { dir: SAMPLE_DIR, items };
}
ipcMain.handle('samples-list', () => listSamples());
ipcMain.handle('samples-read', (_e, rel) => {
  const p = path.resolve(SAMPLE_DIR, String(rel));
  if (!p.startsWith(SAMPLE_DIR + path.sep) || !/\.wav$/i.test(p)) throw new Error('Not a sample');
  return fs.readFileSync(p);
});
ipcMain.handle('samples-open', () => shell.openPath(SAMPLE_DIR));
const pendingFiles = process.argv.slice(1).filter(a => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isFile() && a !== '.');

function send(ch, ...args) { if (win) win.webContents.send(ch, ...args); }

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600,
    backgroundColor: '#15161b', title: 'Mixbox Studio',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('did-finish-load', () => pendingFiles.splice(0).forEach(openPath));
}

function openPath(p) {
  try { send('open-file', { name: path.basename(p), data: fs.readFileSync(p) }); } catch (e) { /* ignore unreadable */ }
}

async function pickFiles(kind) {
  const filters = kind === 'project'
    ? [{ name: 'Mixbox project', extensions: ['mixbox', 'json'] }]
    : [{ name: 'Media', extensions: ['wav', 'mp3', 'ogg', 'flac', 'm4a', 'aac', 'opus', 'mp4', 'webm', 'mkv', 'mov', 'srt', 'vtt'] }, { name: 'All files', extensions: ['*'] }];
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters });
  if (r.canceled) return;
  r.filePaths.forEach(p => kind === 'project' ? send('open-project', fs.readFileSync(p, 'utf8')) : openPath(p));
}

ipcMain.handle('save-file', async (_e, { name, data, filters }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name, filters });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(data));
  return r.filePath;
});

const isMac = process.platform === 'darwin';
const menu = Menu.buildFromTemplate([
  ...(isMac ? [{ role: 'appMenu' }] : []),
  { label: 'File', submenu: [
    { label: 'Open media…', accelerator: 'CmdOrCtrl+O', click: () => pickFiles('media') },
    { label: 'Open project…', accelerator: 'CmdOrCtrl+Shift+O', click: () => pickFiles('project') },
    { label: 'Save project…', accelerator: 'CmdOrCtrl+S', click: () => send('menu', 'save-project') },
    { label: 'Show Digital Node sample pack folder', click: () => shell.openPath(SAMPLE_DIR) },
    { type: 'separator' },
    { label: 'Export editor audio as WAV…', accelerator: 'CmdOrCtrl+E', click: () => send('menu', 'export-wav') },
    { label: 'Export editor audio as MP3…', accelerator: 'CmdOrCtrl+Shift+E', click: () => send('menu', 'export-mp3') },
    { type: 'separator' },
    isMac ? { role: 'close' } : { role: 'quit' }
  ] },
  { label: 'View', submenu: [
    { label: 'Session', accelerator: 'CmdOrCtrl+1', click: () => send('menu', 'view-session') },
    { label: 'Pattern', accelerator: 'CmdOrCtrl+2', click: () => send('menu', 'view-pattern') },
    { label: 'Editor', accelerator: 'CmdOrCtrl+3', click: () => send('menu', 'view-editor') },
    { label: 'Player', accelerator: 'CmdOrCtrl+4', click: () => send('menu', 'view-player') },
    { label: 'Samples', accelerator: 'CmdOrCtrl+5', click: () => send('menu', 'view-samples') },
    { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
    { type: 'separator' }, { role: 'toggleDevTools' }
  ] },
  { role: 'windowMenu' },
  { label: 'Help', role: 'help', submenu: [
    { label: 'Check for updates…', click: () => checkForUpdates(true) },
    { label: 'Mixbox Studio website', click: () => shell.openExternal('https://justjinx-afk.github.io/mixbox-studio/') },
    { label: 'Report a problem', click: () => shell.openExternal(`https://github.com/${REPO}/issues`) }
  ] }
]);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    argv.slice(1).filter(a => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isFile()).forEach(openPath);
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.on('open-file', (e, p) => { e.preventDefault(); if (win) openPath(p); else pendingFiles.push(p); });
  app.whenReady().then(() => { Menu.setApplicationMenu(menu); createWindow(); setTimeout(() => checkForUpdates(false), 3000); });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  app.on('window-all-closed', () => { if (!isMac) app.quit(); });
}
