// App desktop (Electron) — controle total dos atalhos (Ctrl+W/T/N/D/A/S/C/V...) durante a partida.
// Uso:  cd desktop && npm install && GAME_URL=http://SEU_SERVIDOR:3000 npm start
const { app, BrowserWindow, Menu, globalShortcut } = require("electron");

const URL = process.env.GAME_URL || "http://localhost:3000";

function create() {
  Menu.setApplicationMenu(null); // sem menu = sem aceleradores (Ctrl+W, Ctrl+N, Ctrl+R...)
  const win = new BrowserWindow({ width: 1600, height: 900, fullscreen: true, autoHideMenuBar: true, backgroundColor: "#000000", webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.loadURL(URL);
  // bloqueia combinações com Ctrl/Meta/Alt e teclas F do navegador, exceto F11 (alternar tela cheia)
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); return; }
    if (input.control || input.meta || (input.alt && input.key !== "Alt") || /^F\d+$/.test(input.key)) e.preventDefault();
  });
  win.on("focus", () => { for (const k of ["CommandOrControl+W", "CommandOrControl+T", "CommandOrControl+N", "CommandOrControl+R", "CommandOrControl+Shift+R", "Alt+F4"]) { try { globalShortcut.register(k, () => {}); } catch (_) { /* */ } } });
  win.on("blur", () => globalShortcut.unregisterAll());
}
app.whenReady().then(create);
app.on("window-all-closed", () => app.quit());
