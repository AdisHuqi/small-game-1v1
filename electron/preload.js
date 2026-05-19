const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("electronGame", {
  backendUrl: process.env.GAME_BACKEND_URL || ""
});
