const {
  app,
  BrowserWindow,
  ipcMain,
  desktopCapturer,
  dialog,
  shell,
  Menu,
  Tray,
  nativeImage,
} = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const log = require("electron-log");
let autoUpdater;
try {
  // electron-updater is optional during development; require dynamically
  autoUpdater = require("electron-updater").autoUpdater;
} catch (e) {
  autoUpdater = null;
}

let mainWindow;
let tray = null;

const saveDir = path.join(os.homedir(), "Pictures", "Captura");
if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 680,
    minWidth: 760,
    minHeight: 540,
    frame: false,
    transparent: false,
    backgroundColor: "#0f0f0f",
    titleBarStyle: "hidden",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
    icon: path.join(__dirname, "assets", "icon.png"),
  });

  mainWindow.loadFile("index.html");

  mainWindow.on("close", (e) => {
    if (tray) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  setupTray();
  setupIPC();
  setupAutoUpdater();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

function setupTray() {
  try {
    const iconPath = path.join(__dirname, "assets", "tray.png");
    if (fs.existsSync(iconPath)) {
      tray = new Tray(iconPath);
      const ctxMenu = Menu.buildFromTemplate([
        { label: "Ouvrir Captura", click: () => mainWindow.show() },
        { type: "separator" },
        {
          label: "Quitter",
          click: () => {
            tray.destroy();
            app.quit();
          },
        },
      ]);
      tray.setToolTip("Captura");
      tray.setContextMenu(ctxMenu);
      tray.on("click", () =>
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show(),
      );
    }
  } catch (e) {}
}

function setupAutoUpdater() {
  if (!autoUpdater) return;
  try {
    autoUpdater.logger = log;
    autoUpdater.logger.transports.file.level = "info";
    autoUpdater.autoDownload = true;

    autoUpdater.on("checking-for-update", () => {
      mainWindow && mainWindow.webContents.send("update-checking");
    });

    autoUpdater.on("update-available", (info) => {
      mainWindow && mainWindow.webContents.send("update-available", info);
    });

    autoUpdater.on("update-not-available", (info) => {
      mainWindow && mainWindow.webContents.send("update-not-available", info);
    });

    autoUpdater.on("error", (err) => {
      mainWindow &&
        mainWindow.webContents.send("update-error", {
          message: (err && err.message) || String(err),
        });
    });

    autoUpdater.on("download-progress", (progressObj) => {
      mainWindow && mainWindow.webContents.send("update-progress", progressObj);
    });

    autoUpdater.on("update-downloaded", (info) => {
      mainWindow && mainWindow.webContents.send("update-downloaded", info);
    });

    // Optional: check for updates on start
    setTimeout(() => {
      try {
        autoUpdater.checkForUpdates();
      } catch (e) {}
    }, 3000);
  } catch (e) {
    console.error("AutoUpdater setup failed", e);
  }

  // IPC to trigger checks from renderer
  ipcMain.on("check-for-updates", () => {
    if (autoUpdater) autoUpdater.checkForUpdates();
  });

  ipcMain.on("install-update", () => {
    if (autoUpdater) autoUpdater.quitAndInstall();
  });
}

function setupIPC() {
  // Window controls
  ipcMain.on("win-minimize", () => mainWindow.minimize());
  ipcMain.on("win-maximize", () =>
    mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize(),
  );
  ipcMain.on("win-close", () => {
    if (tray) mainWindow.hide();
    else app.quit();
  });
  ipcMain.on("win-quit", () => {
    tray && tray.destroy();
    app.quit();
  });

  // Get sources for recording
  ipcMain.handle("get-sources", async (event, types) => {
    const sources = await desktopCapturer.getSources({
      types: types || ["screen", "window"],
      thumbnailSize: { width: 320, height: 200 },
    });
    return sources.map((s) => ({
      id: s.id,
      name: s.name,
      thumbnail: s.thumbnail.toDataURL(),
      display_id: s.display_id,
    }));
  });

  // Save file
  ipcMain.handle("save-file", async (event, { buffer, filename, type }) => {
    const ext = type === "image" ? ".png" : ".webm";
    const name = filename || `captura-${Date.now()}${ext}`;
    const filePath = path.join(saveDir, name);
    const data = Buffer.from(buffer);
    fs.writeFileSync(filePath, data);
    return filePath;
  });

  // Open save folder
  ipcMain.on("open-folder", () => shell.openPath(saveDir));

  // Get save dir
  ipcMain.handle("get-save-dir", () => saveDir);

  // List saved files
  ipcMain.handle("list-files", () => {
    if (!fs.existsSync(saveDir)) return [];
    return fs
      .readdirSync(saveDir)
      .filter((f) => f.endsWith(".png") || f.endsWith(".webm"))
      .map((f) => {
        const fp = path.join(saveDir, f);
        const stat = fs.statSync(fp);
        return { name: f, path: fp, size: stat.size, mtime: stat.mtime };
      })
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 20);
  });

  // Open file
  ipcMain.on("open-file", (event, filePath) => shell.openPath(filePath));

  // Delete file
  ipcMain.handle("delete-file", (event, filePath) => {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return true;
  });

  // Save dialog
  ipcMain.handle("save-dialog", async (event, defaultName) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.join(saveDir, defaultName),
      filters: defaultName.endsWith(".png")
        ? [{ name: "Images", extensions: ["png"] }]
        : [{ name: "Vidéo", extensions: ["webm", "mp4"] }],
    });
    return result.filePath;
  });
}
