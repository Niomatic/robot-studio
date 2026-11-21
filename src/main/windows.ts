import { BrowserWindow, screen, shell, type BrowserWindowConstructorOptions } from 'electron';
import { join } from 'node:path';
import { MAIN_WINDOW, MAX_WINDOWS, parseView, viewKey, type WindowView } from '@core/windows';
import { fitInto, reachable, type Bounds, type SavedWindow, type WindowLayout } from './layout';

interface Options {
  port: number;
  isDev: boolean;
  title: string;
  layout: WindowLayout;
  /** A sandbox (an agent's experiment) shows its windows without taking the keyboard from whoever is typing. */
  quiet: boolean;
}

/** The size a window of its own opens at: a place needs room, a file is a page of code, a piece of the robot edited by itself something between. */
const sizeOf = (view: WindowView) => ('place' in view ? { width: 1240, height: 820 } : 'file' in view ? { width: 940, height: 720 } : { width: 1180, height: 780 });

/**
 * Puts a window exactly where it is asked. At a fractional display scale Windows hands back a window a pixel
 * or two larger than it was given; a layout that is restored on every start would creep without this.
 */
function setExactBounds(win: BrowserWindow, want: Bounds): void {
  win.setBounds(want);
  const got = win.getBounds();
  if (got.width !== want.width || got.height !== want.height) win.setBounds({ ...want, width: 2 * want.width - got.width, height: 2 * want.height - got.height });
}

/**
 * The windows of the desktop app (brief 115): the main one, and one for each place or
 * source file that was taken out of it. Every window is the same page, loaded with what
 * it shows in its address; what the windows mean is the server's business (WindowService).
 */
export class StudioWindows {
  main: BrowserWindow | null = null;
  /** True once the app is going down: the windows that close then stay in the layout, to come back with it. */
  quitting = false;
  private own = new Map<string, BrowserWindow>();

  constructor(private readonly opts: Options) {}

  /** A window by its id — "main", or the name of what a window of its own shows. */
  get(id: string): BrowserWindow | null {
    const win = id === MAIN_WINDOW ? this.main : this.own.get(id);
    return win && !win.isDestroyed() ? win : null;
  }

  openMain(): void {
    const win = this.create({ width: 1560, height: 960, minWidth: 1120, minHeight: 700 }, {});
    this.main = win;
    win.once('ready-to-show', () => (this.opts.quiet ? win.showInactive() : win.show()));
    // The main window is the app: the windows taken out of it go with it.
    win.on('close', () => {
      this.quitting = true;
      for (const other of [...this.own.values()]) other.close();
    });
    win.on('closed', () => {
      this.main = null;
    });
  }

  /** Opens a window on a view — where it was dropped, or where it last stood — or brings the one it has forward. */
  open(view: WindowView, where: { atCursor?: boolean; saved?: SavedWindow } = {}): void {
    const key = viewKey(view);
    if (this.get(key)) return this.focus(key);
    // The server refuses more than this too, but it only counts a window once it has connected.
    if (this.own.size >= MAX_WINDOWS) return;
    const { saved } = where;
    const areas = screen.getAllDisplays().map((d) => d.workArea);
    const bounds = saved && reachable(areas, saved.bounds) ? saved.bounds : this.spot(view, !!where.atCursor);
    const win = this.create({ ...bounds, minWidth: 640, minHeight: 420 }, { view: key });
    setExactBounds(win, bounds);
    this.own.set(key, win);
    const remember = () => {
      if (!win.isDestroyed() && !('newDesign' in view)) this.opts.layout.set(key, win.getNormalBounds(), win.isMaximized());
    };
    remember();
    win.on('moved', remember);
    win.on('resized', remember);
    win.on('maximize', remember);
    win.on('unmaximize', remember);
    win.once('ready-to-show', () => {
      // A window that comes back with the app must not take the keyboard from whoever is typing.
      if (saved?.maximized) win.maximize();
      else if (saved || this.opts.quiet) win.showInactive();
      else win.show();
    });
    win.on('closed', () => {
      this.own.delete(key);
      // Closed by the person, it is back in the main window for good.
      if (!this.quitting) this.opts.layout.remove(key);
    });
  }

  focus(id: string): void {
    const win = this.get(id);
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  close(id: string): void {
    if (id !== MAIN_WINDOW) this.get(id)?.close();
  }

  /** Brings back the windows that were out when the app last ran. */
  restore(): void {
    for (const saved of this.opts.layout.saved) {
      const view = parseView(saved.key);
      if (view) this.open(view, { saved });
    }
  }

  /** Where a new window goes: its title bar under the cursor when it was dragged out, else a step down and right of the main window. */
  private spot(view: WindowView, atCursor: boolean) {
    const from = this.main?.getBounds();
    if (atCursor) {
      const cursor = screen.getCursorScreenPoint();
      return fitInto(screen.getDisplayNearestPoint(cursor).workArea, sizeOf(view), { x: cursor.x - 160, y: cursor.y - 22 });
    }
    const area = (from ? screen.getDisplayMatching(from) : screen.getPrimaryDisplay()).workArea;
    const step = 48 * (this.own.size + 1);
    return fitInto(area, sizeOf(view), { x: (from?.x ?? area.x) + step, y: (from?.y ?? area.y) + step });
  }

  private create(options: BrowserWindowConstructorOptions, query: Record<string, string>): BrowserWindow {
    const { isDev } = this.opts;
    const win = new BrowserWindow({
      ...options,
      show: false,
      backgroundColor: '#0d0f14',
      title: this.opts.title,
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#11141b', symbolColor: '#aab3c5', height: 44 },
      // Keep rendering while other windows are on top: agents look at the windows through capture_view.
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    });

    // Windows are opened by the shell only (through the server), never by a page.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });

    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type !== 'keyDown') return;
      if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) win.webContents.toggleDevTools();
      if (isDev && input.key === 'F5') win.webContents.reload();
    });

    const params = { port: String(this.opts.port), ...query };
    const load = () => {
      if (win.isDestroyed()) return;
      if (isDev) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/?${new URLSearchParams(params)}`).catch(() => undefined);
      else void win.loadFile(join(__dirname, '../renderer/index.html'), { query: params }).catch(() => undefined);
    };
    // In development the page comes from the dev server, which may not be up yet or may be restarting: keep trying instead of staying blank.
    win.webContents.on('did-fail-load', (_e, code, _description, _url, isMainFrame) => {
      if (isMainFrame && code !== -3) setTimeout(load, 1000); // -3: a load that was replaced by a newer one
    });
    win.webContents.on('render-process-gone', () => setTimeout(load, 500));
    load();
    return win;
  }
}
