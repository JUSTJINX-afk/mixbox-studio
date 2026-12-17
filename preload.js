const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('native', {
  save: (name, data, filters) => ipcRenderer.invoke('save-file', { name, data, filters }),
  samples: {
    list: () => ipcRenderer.invoke('samples-list'),
    read: rel => ipcRenderer.invoke('samples-read', rel),
    open: () => ipcRenderer.invoke('samples-open')
  },
  on: (ch, fn) => { if (['menu', 'open-file', 'open-project'].includes(ch)) ipcRenderer.on(ch, (_e, ...a) => fn(...a)); }
});
