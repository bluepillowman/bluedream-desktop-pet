const { BrowserWindow, dialog, nativeImage, screen } = require("electron");
const path = require("node:path");

const pages = {
  settings: "pet://app/settings.html",
  clipboard: "pet://app/clipboard.html",
};

function createPanels() {
  const windows = new Map();
  const fileIcon = nativeImage.createFromPath(path.join(__dirname, "assets", "tray.png"));

  function show(view) {
    let window = windows.get(view);
    const popup = view === "clipboard";
    if (!window || window.isDestroyed()) {
      window = new BrowserWindow({
        title: popup ? "剪贴板仓库" : "BlueDream 桌宠设置",
        width: popup ? 402 : 860,
        height: popup ? 448 : 680,
        minWidth: popup ? 340 : 430,
        minHeight: popup ? 300 : 425,
        backgroundColor: "#ddebfa",
        show: false,
        autoHideMenuBar: true,
        icon: fileIcon,
        skipTaskbar: popup,
        alwaysOnTop: popup,
        maximizable: !popup,
        fullscreenable: !popup,
        webPreferences: {
          preload: path.join(__dirname, "panel-preload.cjs"),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          spellcheck: false,
        },
      });
      windows.set(view, window);
      window.removeMenu();
      window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      window.webContents.on("will-navigate", (event) => event.preventDefault());
      window.once("ready-to-show", () => window.show());
      window.on("closed", () => windows.delete(view));
      void window.loadURL(pages[view]);
    } else {
      if (window.isMinimized()) window.restore();
      window.show();
    }

    if (popup) {
      const cursor = screen.getCursorScreenPoint();
      const area = screen.getDisplayNearestPoint(cursor).workArea;
      const [width, height] = window.getSize();
      window.setPosition(
        Math.max(area.x, Math.min(area.x + area.width - width, cursor.x + 12)),
        Math.max(area.y, Math.min(area.y + area.height - height, cursor.y - height - 8)),
      );
    }
  }

  return {
    show,
    send(view, channel, data) {
      windows.get(view)?.webContents.send(channel, data);
    },
    from(event, view) {
      const contents = windows.get(view)?.webContents;
      return contents && event.sender === contents && event.senderFrame === contents.mainFrame &&
        event.senderFrame.url === pages[view];
    },
    async confirmRemoval(name) {
      const window = windows.get("settings");
      if (!window || window.isDestroyed()) return false;
      const result = await dialog.showMessageBox(window, {
        type: "warning",
        title: "删除角色",
        message: `删除 ${name}？`,
        buttons: ["取消", "删除"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      return result.response === 1;
    },
    startFileDrag(view, files) {
      windows.get(view)?.webContents.startDrag({ file: files[0], files, icon: fileIcon });
    },
  };
}

module.exports = { createPanels };
