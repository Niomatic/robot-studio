import { BrowserWindow, Menu, app, dialog, session, shell } from 'electron';
import { join } from 'node:path';
import { MAIN_WINDOW } from '@core/windows';
import { startServer, type FileKind, type StudioServer } from '../server/http';
import { WindowLayout } from './layout';
import { StudioWindows } from './windows';
import { openVoiceTyping } from './voiceTyping';

/**
 * Electron shell. It owns nothing but the windows: the project lives in the embedded
 * server (src/server), and the UI is a WebSocket client of that server.
 */

let windows: StudioWindows | null = null;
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
 * workspace (the window may be behind other windows), then captures it. `id` names the
 * window: the main one, or one that shows a place or a file of its own.
 */
async function captureScreenshot(maxWidth: number, workspace?: string, id = MAIN_WINDOW): Promise<{ data: Buffer; mimeType: string }> {
  const win = windows?.get(id);
  if (!win) throw new Error(id === MAIN_WINDOW ? 'The Robot Studio window is not open.' : `No window "${id}" is open: list_windows names the ones that are.`);
  if (win.isMinimized()) win.restore();
  // Resolves with the workspace on screen once it is the wanted one (or time is up), or null when the studio is not drawn at all.
  const look = (ms: number): Promise<string | null> =>
    win.webContents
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
    const loaded = new Promise<void>((done) => win.webContents.once('did-finish-load', () => done()));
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

async function main(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  app.on('second-instance', () => windows?.focus(MAIN_WINDOW));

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
    // A project folder's project.rsproj or an exported .robotstudio file — told apart by what they hold; also a project from before packages (.rsproj).
    // An export from before 2026-11-18 (.robotstudio.zip) is a choice of its own, out of the way.
    project: [
      { name: 'Robot Studio project', extensions: ['rsproj', 'robotstudio'] },
      { name: 'Older Robot Studio export', extensions: ['zip'] },
      // A KiCad schematic, read into a new project (brief 166, S3d).
      { name: 'KiCad schematic or project', extensions: ['kicad_sch', 'kicad_pro'] },
    ],
    archive: [{ name: 'Robot Studio project', extensions: ['robotstudio'] }],
    step: [{ name: 'STEP model', extensions: ['step', 'stp'] }],
    stl: [{ name: 'STL mesh', extensions: ['stl'] }],
    '3mf': [{ name: '3MF mesh', extensions: ['3mf'] }],
    pdf: [{ name: 'PDF drawing', extensions: ['pdf'] }],
    svg: [{ name: 'SVG drawing', extensions: ['svg'] }],
    dxf: [{ name: 'DXF drawing', extensions: ['dxf'] }],
    zip: [{ name: 'Zip archive', extensions: ['zip'] }],
    xml: [{ name: 'IPC-2581 board', extensions: ['xml'] }],
    d356: [{ name: 'IPC-D-356 netlist', extensions: ['d356', 'ipc'] }],
    // A printer's or a mill's program, to simulate (brief 211).
    gcode: [{ name: 'G-code', extensions: ['gcode', 'gco', 'g', 'nc', 'ngc', 'tap', 'cnc', 'gc'] }],
    model: [{ name: 'AI model', extensions: ['onnx', 'safetensors', 'gguf', 'tflite', 'pt', 'pth', 'ckpt', 'bin', 'engine', 'plan'] }, { name: 'Any file', extensions: ['*'] }],
  };
  server = await startServer({
    dataDir: app.getPath('userData'),
    version: app.getVersion(),
    port: Number(process.env.ROBOT_STUDIO_PORT) || undefined,
    firstRunSample: true,
    samplesDir: join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'samples'),
    // The add-ons that came beside this copy of the app: offered in Settings → Add-ons, installed only when asked for.
    addonsDir: join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'addons'),
    // The runtimes that came beside this copy of the app (ONNX Runtime, which the AI place runs a model with).
    runtimesDir: join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'runtimes'),
    hooks: {
      captureScreenshot,
      pickOpenFile: async (startDir, kind) => {
        const o = { properties: ['openFile' as const], filters: FILTERS[kind], ...(startDir ? { defaultPath: startDir } : {}) };
        const win = windows?.main;
        const r = win ? await dialog.showOpenDialog(win, o) : await dialog.showOpenDialog(o);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      },
      pickSaveFile: async (suggestedName, kind) => {
        const o = { defaultPath: join(app.getPath('documents'), suggestedName), filters: FILTERS[kind] };
        const win = windows?.main;
        const r = win ? await dialog.showSaveDialog(win, o) : await dialog.showSaveDialog(o);
        return r.canceled ? null : (r.filePath ?? null);
      },
      pickFolder: async (startDir, title) => {
        const o = { title: title ?? 'Where to write the build', properties: ['openDirectory' as const, 'createDirectory' as const], defaultPath: startDir ?? app.getPath('documents') };
        const win = windows?.main;
        const r = win ? await dialog.showOpenDialog(win, o) : await dialog.showOpenDialog(o);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      },
      revealPath: (path) => void shell.openPath(path),
      revealProjectEntry: async (path, kind) => {
        if (kind === 'file') {
          shell.showItemInFolder(path);
          return;
        }
        const error = await shell.openPath(path);
        if (error) throw new Error(error);
      },
      openWindow: (view, atCursor) => windows?.open(view, { atCursor }),
      focusWindow: (id) => windows?.focus(id),
      closeWindow: (id) => windows?.close(id),
      // A note spoken in the desktop app (brief 204): Windows voice typing, on the field that has the focus.
      dictate: openVoiceTyping,
    },
  });
  console.log(`[robot-studio] MCP server: ${server.info.mcpUrl}`);
  console.log(`[robot-studio] data: ${server.info.dataDir}`);

  windows = new StudioWindows({ port: server.port, isDev, title: sandboxDir ? 'Robot Studio — sandbox' : 'Robot Studio', layout: new WindowLayout(join(app.getPath('userData'), 'windows.json')), quiet: !!sandboxDir });
  windows.openMain();
  // The places and files that were in a window of their own come back where they stood.
  windows.restore();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) windows?.openMain();
  });
}

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  if (windows) windows.quitting = true;
  void server?.close();
});

main().catch((e) => {
  console.error('[robot-studio] failed to start:', e);
  // In development the launcher restarts us after the next save; a modal box would only block that.
  if (!isDev) dialog.showErrorBox('Robot Studio could not start', e instanceof Error ? e.message : String(e));
  app.exit(1);
});
