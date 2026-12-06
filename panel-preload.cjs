const { contextBridge, ipcRenderer } = require("electron");

if (location.pathname === "/settings.html") {
  contextBridge.exposeInMainWorld("petSettings", {
    get: () => ipcRenderer.invoke("settings:get"),
    autostart: (enabled) => ipcRenderer.invoke("settings:autostart", enabled),
    setEnabled: (id, enabled) => ipcRenderer.invoke("settings:enabled", id, enabled),
    remove: (id) => ipcRenderer.invoke("settings:remove", id),
    openAbout: (destination) => ipcRenderer.invoke("settings:about", destination),
    refresh: () => ipcRenderer.invoke("settings:refresh"),
    download: (id) => ipcRenderer.invoke("settings:download", id),
    getUpdate: () => ipcRenderer.invoke("update:get"),
    checkUpdate: () => ipcRenderer.invoke("update:check"),
    downloadUpdate: () => ipcRenderer.invoke("update:download"),
    installUpdate: () => ipcRenderer.invoke("update:install"),
    openRelease: () => ipcRenderer.invoke("update:open-release"),
    onUpdate: (callback) => ipcRenderer.on("update:state", (_event, state) => callback(state)),
    onRoster: (callback) => ipcRenderer.on("settings:roster", (_event, roster) => callback(roster)),
  });
}
if (location.pathname === "/clipboard.html") {
  contextBridge.exposeInMainWorld("petClipboard", {
    get: () => ipcRenderer.invoke("clipboard:get"),
    preview: (id) => ipcRenderer.invoke("clipboard:preview", id),
    restore: (id) => ipcRenderer.invoke("clipboard:restore", id),
    dragFiles: (id) => ipcRenderer.send("clipboard:drag", id),
    onChange: (callback) => ipcRenderer.on("clipboard:changed", (_event, history) => callback(history)),
    onError: (callback) => ipcRenderer.on("clipboard:error", (_event, message) => callback(message)),
  });
}
