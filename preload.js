const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  // Window controls
  minimize: () => ipcRenderer.send("win-minimize"),
  maximize: () => ipcRenderer.send("win-maximize"),
  close: () => ipcRenderer.send("win-close"),
  quit: () => ipcRenderer.send("win-quit"),

  // Capture
  getSources: (types) => ipcRenderer.invoke("get-sources", types),

  // Files
  saveFile: (data) => ipcRenderer.invoke("save-file", data),
  saveDialog: (name) => ipcRenderer.invoke("save-dialog", name),
  openFolder: () => ipcRenderer.send("open-folder"),
  getSaveDir: () => ipcRenderer.invoke("get-save-dir"),
  listFiles: () => ipcRenderer.invoke("list-files"),
  openFile: (fp) => ipcRenderer.send("open-file", fp),
  deleteFile: (fp) => ipcRenderer.invoke("delete-file", fp),
  // Auto-updater
  checkForUpdates: () => ipcRenderer.send("check-for-updates"),
  installUpdate: () => ipcRenderer.send("install-update"),
  onUpdateChecking: (cb) => ipcRenderer.on("update-checking", () => cb()),
  onUpdateAvailable: (cb) =>
    ipcRenderer.on("update-available", (e, info) => cb(info)),
  onUpdateNotAvailable: (cb) =>
    ipcRenderer.on("update-not-available", (e, info) => cb(info)),
  onUpdateError: (cb) => ipcRenderer.on("update-error", (e, err) => cb(err)),
  onUpdateProgress: (cb) =>
    ipcRenderer.on("update-progress", (e, progress) => cb(progress)),
  onUpdateDownloaded: (cb) =>
    ipcRenderer.on("update-downloaded", (e, info) => cb(info)),
});
