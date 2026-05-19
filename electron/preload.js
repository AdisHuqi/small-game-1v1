const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronGame", {
  backendUrl: process.env.GAME_BACKEND_URL || "",
  setFullscreen: (enabled) => ipcRenderer.invoke("fullscreen:set", Boolean(enabled)),
  isFullscreen: () => ipcRenderer.invoke("fullscreen:get")
});
