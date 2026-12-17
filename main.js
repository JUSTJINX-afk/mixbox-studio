const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let win;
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
