import { BrowserWindow, Menu, app, dialog, session, shell } from 'electron';
import { join } from 'node:path';
import { startServer, type FileKind, type StudioServer } from '../server/http';

/**
 * Electron shell. It owns nothing but the window: the project lives in the embedded
 * server (src/server), and the UI is a WebSocket client of that server.
 */

let win: BrowserWindow | null = null;
let server: StudioServer | null = null;

const isDev = !app.isPackaged && !!process.env.ELECTRON_RENDERER_URL;

// A sandbox instance (npm run sandbox) keeps its projects in its own folder, apart from the user's.
const sandboxDir = process.env.ROBOT_STUDIO_DATA_DIR;
if (sandboxDir) app.setPath('userData', sandboxDir);

// A covered window must still paint, otherwise screenshots taken for agents are stale.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

/**
 * Screenshot for agents. Waits until the UI has actually rendered the requested
 * workspace (the window may be behind other windows), then captures it.
 */
async function captureScreenshot(maxWidth: number, workspace?: string): Promise<{ data: Buffer; mimeType: string }> {
  if (!win || win.isDestroyed()) throw new Error('The Robot Studio window is not open.');
  if (win.isMinimized()) win.restore();
  // Resolves with the workspace on screen once it is the wanted one (or time is up), or null when the studio is not drawn at all.
  const look = (ms: number): Promise<string | null> =>
    win!.webContents
      .executeJavaScript(
        `new Promise((done) => {
          const deadline = Date.now() + ${ms};
          const tick = () => {
            const now = document.querySelector('.app')?.dataset.workspace ?? null;
            if (now && ${workspace ? `now === ${JSON.stringify(workspace)}` : 'true'}) setTimeout(() => done(now), 350);
            else if (Date.now() > deadline) done(now);
            else setTimeout(tick, 60);
          };
          tick();
        })`,
        true,
      )
      .catch(() => null);
  let shown = await look(4000);
  if (shown === null) {
    // The window is up but the studio is not on it (stuck connecting, or a failed load): load it afresh once.
    const loaded = new Promise<void>((done) => win!.webContents.once('did-finish-load', () => done()));
    win.webContents.reload();
    await Promise.race([loaded, new Promise<void>((done) => setTimeout(done, 8000))]);
    shown = await look(10000);
  }
  if (shown === null) throw new Error('The Robot Studio window is not showing the studio — it is still connecting to its server. Nothing was captured; check that "npm run dev" is running.');
  win.webContents.invalidate();
  let image = await win.webContents.capturePage();
  const size = image.getSize();
  if (!size.width || !size.height) throw new Error('The window could not be captured (is it visible?).');
  if (size.width > maxWidth) image = image.resize({ width: maxWidth, quality: 'best' });
  return { data: image.toJPEG(85), mimeType: 'image/jpeg' };
}

function createWindow(port: number): void {
  win = new BrowserWindow({
    width: 1560,
    height: 960,
    minWidth: 1120,
    minHeight: 700,
    show: false,
    backgroundColor: '#0d0f14',
    title: sandboxDir ? 'Robot Studio — sandbox' : 'Robot Studio',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#11141b', symbolColor: '#aab3c5', height: 44 },
    // Keep rendering while other windows are on top: agents look at this window through capture_view.
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });

  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => {
    win = null;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) win?.webContents.toggleDevTools();
    if (isDev && input.key === 'F5') win?.webContents.reload();
  });

  const query = { port: String(port) };
  const load = () => {
    if (!win || win.isDestroyed()) return;
    if (isDev) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/?port=${port}`).catch(() => undefined);
    else void win.loadFile(join(__dirname, '../renderer/index.html'), { query }).catch(() => undefined);
  };
  // In development the page comes from the dev server, which may not be up yet or may be restarting: keep trying instead of staying blank.
  win.webContents.on('did-fail-load', (_e, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) setTimeout(load, 1000); // -3: a load that was replaced by a newer one
  });
  win.webContents.on('render-process-gone', () => setTimeout(load, 500));
  load();
}

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  await app.whenReady();
  Menu.setApplicationMenu(null);

  if (!isDev) {
    // Production: the UI may only load its own files and talk to the local server.
    session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
      cb({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' ws://127.0.0.1:* http://127.0.0.1:*",
          ],
        },
      });
    });
  }

  const FILTERS: Record<FileKind, Electron.FileFilter[]> = {
    // The manifest of a project folder, an exported archive, or a project from before packages.
    project: [{ name: 'Robot Studio project', extensions: ['robotstudio', 'zip', 'rsproj'] }],
    archive: [{ name: 'Robot Studio project archive', extensions: ['zip'] }],
    step: [{ name: 'STEP model', extensions: ['step', 'stp'] }],
    stl: [{ name: 'STL mesh', extensions: ['stl'] }],
    pdf: [{ name: 'PDF drawing', extensions: ['pdf'] }],
    svg: [{ name: 'SVG drawing', extensions: ['svg'] }],
    dxf: [{ name: 'DXF drawing', extensions: ['dxf'] }],
  };
  server = await startServer({
    dataDir: app.getPath('userData'),
    version: app.getVersion(),
    port: Number(process.env.ROBOT_STUDIO_PORT) || undefined,
    firstRunSample: true,
    samplesDir: join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'samples'),
    hooks: {
      captureScreenshot,
      pickOpenFile: async (startDir, kind) => {
        const o = { properties: ['openFile' as const], filters: FILTERS[kind], ...(startDir ? { defaultPath: startDir } : {}) };
        const r = win ? await dialog.showOpenDialog(win, o) : await dialog.showOpenDialog(o);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      },
      pickSaveFile: async (suggestedName, kind) => {
        const o = { defaultPath: join(app.getPath('documents'), suggestedName), filters: FILTERS[kind] };
        const r = win ? await dialog.showSaveDialog(win, o) : await dialog.showSaveDialog(o);
        return r.canceled ? null : (r.filePath ?? null);
      },
      pickFolder: async (startDir) => {
        const o = { title: 'Where to write the build', properties: ['openDirectory' as const, 'createDirectory' as const], defaultPath: startDir ?? app.getPath('documents') };
        const r = win ? await dialog.showOpenDialog(win, o) : await dialog.showOpenDialog(o);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      },
      revealPath: (path) => void shell.openPath(path),
    },
  });
  console.log(`[robot-studio] MCP server: ${server.info.mcpUrl}`);
  console.log(`[robot-studio] data: ${server.info.dataDir}`);

  createWindow(server.port);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && server) createWindow(server.port);
  });
}

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  void server?.close();
});

main().catch((e) => {
  console.error('[robot-studio] failed to start:', e);
  // In development the launcher restarts us after the next save; a modal box would only block that.
  if (!isDev) dialog.showErrorBox('Robot Studio could not start', e instanceof Error ? e.message : String(e));
  app.exit(1);
});
