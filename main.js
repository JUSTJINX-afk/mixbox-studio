const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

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
  { role: 'windowMenu' }
]);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    argv.slice(1).filter(a => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isFile()).forEach(openPath);
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.on('open-file', (e, p) => { e.preventDefault(); if (win) openPath(p); else pendingFiles.push(p); });
  app.whenReady().then(() => { Menu.setApplicationMenu(menu); createWindow(); });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  app.on('window-all-closed', () => { if (!isMac) app.quit(); });
}
