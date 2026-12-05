const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("petDesktop", {
  updateRegions: (regions) => ipcRenderer.send("pet:regions", regions),
  setPointerCaptured: (active) => ipcRenderer.send("pet:captured", active),
  setMode: (mode) => ipcRenderer.send("pet:mode", mode),
  setLyricsEnabled: (enabled) => ipcRenderer.send("pet:lyrics", enabled),
  onMedia: (callback) => ipcRenderer.on("pet:media", (_event, snapshot) => callback(snapshot)),
  togglePlayback: () => ipcRenderer.invoke("pet:toggle-playback"),
  getRoster: () => ipcRenderer.invoke("pet:get-roster"),
  onRoster: (callback) => ipcRenderer.on("pet:roster", (_event, roster) => callback(roster)),
  openPanel: (view) => ipcRenderer.send("pet:open-panel", view),
  openMenu: () => ipcRenderer.send("pet:menu"),
  onCommand: (callback) =>
    ipcRenderer.on("pet:command", (_event, action, value) => callback(action, value)),
});
