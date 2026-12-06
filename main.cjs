const { app, BrowserWindow, ipcMain, Menu, net, protocol, screen, session, shell, Tray } = require("electron");
const path = require("node:path");
const { watchMedia } = require("./media.cjs");
const { createPanels } = require("./panels.cjs");
const { createPetStore } = require("./pet-store.cjs");
const { createClipboardHistory } = require("./clipboard-history.cjs");
const { createUpdater } = require("./updates.cjs");
const { pathToFileURL } = require("node:url");

const { repository } = require("./package.json");
const githubProfile = "https://github.com/bluepillowman";

function onlineProject() {
  const url = typeof repository === "string" ? repository : repository?.url;
  const gitHubUrl = url?.replace(/^git\+/, "").replace(/\.git$/, "");
  return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(gitHubUrl ?? "") ? gitHubUrl : null;
}

const appId = "pro.bluedream.desktoppet";
const title = "BlueDream 桌宠";
const entry = "pet://app/index.html";
const resources = new Set([
  "index.html", "renderer.js", "pet.css", "controls.css",
  "settings.html", "settings.js", "clipboard.html", "clipboard.js", "panels.css", "app-logo.png",
  "pets/emotes-sheet.png",
]);


let stage;
let petStore;
let clipboardHistory;
let updater;
let panels;
let tray;
let mode = "all";
let pinned = true;
let regions = [];
let pointerCaptured = false;
let mouseIgnored = true;
let workArea;
let music;
let wantedLyrics = false;

protocol.registerSchemesAsPrivileged([
  { scheme: "pet", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
app.setAppUserModelId(appId);

function send(action, value) {
  stage?.webContents.send("pet:command", action, value);
}

function petMenu() {
  const modes = [
    ["all", "全员出动"],
    ...petStore.roster().filter((pet) => pet.enabled).map(({ id, name }) => [id, name]),
    ["off", "全部休息"],
  ];
  return Menu.buildFromTemplate([
    { label: "设置", click: () => panels.show("settings") },
    { label: "剪贴板仓库", click: () => panels.show("clipboard") },
    { type: "separator" },
    {
      label: "出场角色",
      submenu: modes.map(([id, label]) => ({
        label,
        type: "radio",
        checked: mode === id,
        click: () => send("mode", id),
      })),
    },
    { label: "全息表演", enabled: mode !== "off", click: () => send("perform") },
    { type: "separator" },
    {
      label: "窗口置顶",
      type: "checkbox",
      checked: pinned,
      click: (item) => {
        pinned = item.checked;
        stage?.setAlwaysOnTop(pinned);
        refreshTray();
      },
    },
    { label: "退出 BlueDream 桌宠", click: () => app.quit() },
  ]);
}

function refreshTray() {
  tray.setContextMenu(petMenu());
}

function syncMouseInput() {
  if (!stage || stage.isDestroyed() || !workArea) return;
  let interactive = pointerCaptured;
  if (!interactive && regions.length > 0) {
    const cursor = screen.getCursorScreenPoint();
    const x = cursor.x - workArea.x;
    const y = cursor.y - workArea.y;
    interactive = regions.some(([left, top, right, bottom]) =>
      x >= left && x < right && y >= top && y < bottom
    );
  }

  const ignore = !interactive;
  if (mouseIgnored !== ignore) {
    mouseIgnored = ignore;
    stage.setIgnoreMouseEvents(ignore);
  }
}

function moveToWorkArea() {
  workArea = screen.getPrimaryDisplay().workArea;
  stage.setBounds(workArea, false);
  syncMouseInput();
}

function broadcastRoster(roster) {
  stage?.webContents.send("pet:roster", roster);
  panels.send("settings", "settings:roster", roster);
  refreshTray();
}

function loginOptions() {
  return app.isPackaged
    ? { path: process.execPath, args: [] }
    : { path: process.execPath, args: [app.getAppPath()] };
}

function autostartEnabled() {
  return app.getLoginItemSettings(loginOptions()).openAtLogin;
}

function registerPanels() {
  const usePanel = (channel, view, action) => ipcMain.handle(channel, (event, ...arguments_) => {
    if (!panels.from(event, view)) throw Error("无效的窗口");
    return action(...arguments_);
  });
  usePanel("settings:get", "settings", () => ({
    roster: petStore.roster(), autostart: autostartEnabled(),
    catalog: petStore.catalog(),
  }));
  usePanel("settings:autostart", "settings", (enabled) => {
    if (typeof enabled !== "boolean") throw Error("无效的启动设置");
    app.setLoginItemSettings({ ...loginOptions(), name: appId, openAtLogin: enabled });
    const actual = autostartEnabled();
    if (actual !== enabled) throw Error("Windows 未保存开机自启设置");
    return actual;
  });
  usePanel("settings:enabled", "settings", (id, enabled) => {
    if (typeof id !== "string" || typeof enabled !== "boolean") throw Error("无效的角色设置");
    const roster = petStore.setEnabled(id, enabled);
    broadcastRoster(roster);
    return roster;
  });
  usePanel("settings:remove", "settings", async (id) => {
    if (typeof id !== "string") throw Error("无效的角色");
    const pet = petStore.roster().find((item) => item.id === id);
    if (!pet || !await panels.confirmRemoval(pet.name)) return null;
    const roster = petStore.remove(id);
    broadcastRoster(roster);
    return { roster, catalog: petStore.catalog() };
  });
  usePanel("settings:about", "settings", async (destination) => {
    if (destination === "github") return shell.openExternal(githubProfile);
    if (destination !== "project") throw Error("无效的链接");
    const url = onlineProject();
    if (url) return shell.openExternal(url);
    const error = await shell.openPath(app.isPackaged ? path.dirname(process.execPath) : app.getAppPath());
    if (error) throw Error("无法打开项目目录");
  });
  usePanel("settings:refresh", "settings", () => petStore.refresh());
  usePanel("settings:download", "settings", async (id) => {
    if (typeof id !== "string") throw Error("无效的角色");
    const roster = await petStore.download(id);
    broadcastRoster(roster);
    return petStore.catalog();
  });
  usePanel("update:get", "settings", () => updater.current());
  usePanel("update:check", "settings", () => updater.check());
  usePanel("update:download", "settings", () => updater.download());
  usePanel("update:install", "settings", () => updater.install());
  usePanel("update:open-release", "settings", () => updater.openRelease());
  usePanel("clipboard:get", "clipboard", () => ({
    entries: clipboardHistory.snapshot(), limit: clipboardHistory.limit,
  }));
  usePanel("clipboard:preview", "clipboard", (id) => clipboardHistory.preview(id));
  usePanel("clipboard:restore", "clipboard", (id) => clipboardHistory.restore(id));
  ipcMain.on("clipboard:drag", (event, id) => {
    if (!panels.from(event, "clipboard")) return;
    try {
      const files = clipboardHistory.getDragFiles(id);
      panels.startFileDrag("clipboard", files);
    } catch (error) {
      panels.send("clipboard", "clipboard:error", error.message);
    }
  });
}

function isStageFrame(event) {
  return event.sender === stage?.webContents &&
    event.senderFrame === stage.webContents.mainFrame &&
    event.senderFrame.url === entry;
}

function createStage() {
  workArea = screen.getPrimaryDisplay().workArea;
  stage = new BrowserWindow({
    ...workArea,
    show: false,
    title,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: pinned,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });
  stage.removeMenu();
  stage.setIgnoreMouseEvents(true);
  stage.webContents.setZoomFactor(1);
  stage.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  stage.webContents.on("will-navigate", (event) => event.preventDefault());
  stage.webContents.on("render-process-gone", () => {
    regions = [];
    pointerCaptured = false;
    syncMouseInput();
  });
  stage.once("ready-to-show", () => stage.showInactive());
  stage.webContents.once("did-finish-load", () => {
    const nativeDir = app.isPackaged ? process.resourcesPath : path.join(__dirname, "native");
    const lyricsDir = app.isPackaged
      ? process.resourcesPath
      : path.join(__dirname, ".build", "media");
    music = watchMedia(
      path.join(nativeDir, "BlueDream.MediaSession.exe"),
      path.join(lyricsDir, "BlueDream.NetEaseLyrics", "BlueDream.NetEaseLyrics.exe"),
      (snapshot) => {
        if (stage && !stage.isDestroyed()) stage.webContents.send("pet:media", snapshot);
      },
    );
    music.setLyricsEnabled(wantedLyrics && mode !== "off");
  });
  stage.on("closed", () => {
    stage = undefined;
    app.quit();
  });
  void stage.loadURL(entry);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    // Starting the shortcut again restores pets from rest mode.
    if (mode === "off") send("mode", "all");
    stage?.showInactive();
  });

  app.whenReady().then(() => {
    panels = createPanels();
    updater = createUpdater(onlineProject(), (state) => panels.send("settings", "update:state", state));
    petStore = createPetStore(app.getPath("userData"));
    clipboardHistory = createClipboardHistory(
      app.getPath("userData"),
      path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, "native"), "BlueDream.Clipboard.exe"),
      (entries) => panels.send("clipboard", "clipboard:changed", { entries, limit: clipboardHistory.limit }),
    );
    registerPanels();
    protocol.handle("pet", async (request) => {
      const url = new URL(request.url);
      const asset = url.pathname.slice(1);
      if (url.host !== "app") return new Response(null, { status: 404 });
      const preview = /^previews\/([a-z][a-z0-9-]{0,23})\/([a-f0-9]{64})\.png$/.exec(asset);
      if (preview) {
        const data = await petStore.preview(preview[1], preview[2]).catch(() => null);
        return data ? new Response(data, {
          headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
        }) : new Response(null, { status: 404 });
      }
      const downloaded = /^downloaded\/([a-f0-9]{64})\.png$/.exec(asset);
      const filename = downloaded ? petStore.resolveAsset(downloaded[1])
        : resources.has(asset) ? path.join(__dirname, "renderer", asset) : null;
      return filename ? net.fetch(pathToFileURL(filename).href) : new Response(null, { status: 404 });
    });
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));

    ipcMain.on("pet:regions", (event, nextRegions) => {
      if (!isStageFrame(event) || !Array.isArray(nextRegions)) return;
      regions = nextRegions.slice(0, 33).filter((rect) =>
        Array.isArray(rect) && rect.length === 4 && rect.every(Number.isFinite)
      );
      syncMouseInput();
    });
    ipcMain.on("pet:captured", (event, active) => {
      if (!isStageFrame(event)) return;
      pointerCaptured = active === true;
      syncMouseInput();
    });
    ipcMain.on("pet:mode", (event, nextMode) => {
      if (!isStageFrame(event) || (!["all", "off"].includes(nextMode) &&
          !petStore.roster().some((pet) => pet.id === nextMode && pet.enabled))) return;
      mode = nextMode;
      if (mode === "off") pointerCaptured = false;
      music?.setLyricsEnabled(wantedLyrics && mode !== "off");
      refreshTray();
      syncMouseInput();
    });
    ipcMain.on("pet:lyrics", (event, enabled) => {
      if (!isStageFrame(event) || typeof enabled !== "boolean") return;
      wantedLyrics = enabled;
      music?.setLyricsEnabled(wantedLyrics && mode !== "off");
    });
    ipcMain.handle("pet:toggle-playback", (event) =>
      isStageFrame(event) ? music?.togglePlayback() ?? false : false,
    );
    ipcMain.handle("pet:get-roster", (event) => isStageFrame(event) ? petStore.roster() : []);
    ipcMain.on("pet:open-panel", (event, view) => {
      if (isStageFrame(event) && ["settings", "clipboard"].includes(view)) panels.show(view);
    });
    ipcMain.on("pet:menu", (event) => {
      if (isStageFrame(event)) petMenu().popup({ window: stage });
    });

    tray = new Tray(path.join(__dirname, "assets", "tray.png"));
    tray.setToolTip(title);
    tray.on("click", () => tray.popUpContextMenu());
    refreshTray();
    createStage();
    void petStore.ensureDefault().then((roster) => {
      if (roster && stage && !stage.isDestroyed()) broadcastRoster(roster);
    }).catch(() => console.warn("Could not download default pet"));

    const hitTest = setInterval(syncMouseInput, 20);
    app.once("will-quit", () => {
      music?.dispose();
      clipboardHistory?.dispose();
      clearInterval(hitTest);
    });
    screen.on("display-metrics-changed", moveToWorkArea);
    screen.on("display-added", moveToWorkArea);
    screen.on("display-removed", moveToWorkArea);
  });
}
