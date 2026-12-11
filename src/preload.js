const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tex', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (d) => ipcRenderer.invoke('data:save', d),
  dataPath: () => ipcRenderer.invoke('data:path'),
  openFolder: () => ipcRenderer.invoke('data:openFolder'),
  saveFile: (o) => ipcRenderer.invoke('file:save', o),
  openFile: (o) => ipcRenderer.invoke('file:open', o),
  savePdf: (o) => ipcRenderer.invoke('pdf:save', o),
  pickFolder: () => ipcRenderer.invoke('folder:pick'),
  writeBackup: (o) => ipcRenderer.invoke('backup:write', o),
  celularStart: (o) => ipcRenderer.invoke('celular:start', o),
  celularStop: () => ipcRenderer.invoke('celular:stop'),
});
