const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('native', {
  save: (name, data, filters) => ipcRenderer.invoke('save-file', { name, data, filters }),
  on: (ch, fn) => { if (['menu', 'open-file', 'open-project'].includes(ch)) ipcRenderer.on(ch, (_e, ...a) => fn(...a)); }
});
