import { EventEmitter } from 'node:events';
import type { RobotPartsAction, ServerPush } from '@core/protocol';
import type { Workspace } from '@core/types';
import { MAIN_WINDOW, MAX_WINDOWS, fallbackPlace, heldPlaces, isDesign, parseView, placeOf, viewKey, type CodeTarget, type StudioWindow, type WindowView } from '@core/windows';
import type { ProjectStore } from '../store';

/** A window that is connected: what it shows (null = a main window) and the way to tell it something. */
export interface WindowClient {
  view: WindowView | null;
  send(msg: ServerPush): void;
}

/** What only the desktop shell can do with windows. All optional: in a browser the page opens its own. */
export interface WindowShell {
  /** Opens a window on a view — under the cursor when it was dragged out — or brings the one it has forward. */
  open?(view: WindowView, atCursor: boolean): void;
  focus?(id: string): void;
  close?(id: string): void;
}

/**
 * The windows of the studio (brief 115): which places and files are in a window of their
 * own — and which sub-assemblies and parts are being edited in one (brief 175) — and where a
 * place is shown when somebody asks for it. A window counts from the moment it connects
 * until it is gone — the shell's and a browser's alike.
 *
 * Event: "change" — the list of windows is another one.
 */
export class WindowService extends EventEmitter {
  private clients = new Set<WindowClient>();

  constructor(private readonly store: ProjectStore, private readonly shell: WindowShell = {}) {
    super();
  }

  /** The windows of their own, each view once however many sockets show it. */
  get list(): StudioWindow[] {
    const byId = new Map<string, StudioWindow>();
    for (const { view } of this.clients) if (view) byId.set(viewKey(view), { id: viewKey(view), view });
    return [...byId.values()];
  }

  /** Whether a window that is connected shows this place right now: the main window on it, or a window of its own. */
  shows(place: Workspace): boolean {
    for (const { view } of this.clients) if (view ? 'place' in view && view.place === place : this.store.ui.workspace === place) return true;
    return false;
  }

  join(client: WindowClient): void {
    const before = this.list.length;
    this.clients.add(client);
    // A place is in one window only: the main window leaves the one that was taken out of it.
    if (client.view && 'place' in client.view && placeOf(this.store.ui.workspace) === client.view.place) {
      const next = fallbackPlace(heldPlaces(this.list));
      if (next) this.store.setUi({ workspace: next }, 'window');
    }
    if (this.list.length !== before) this.emit('change');
  }

  leave(client: WindowClient): void {
    const before = this.list.length;
    this.clients.delete(client);
    if (this.list.length !== before) this.emit('change');
  }

  /** Takes a view out into a window of its own; one that is out already comes forward. */
  open(key: unknown, atCursor = false): StudioWindow {
    const view = parseView(key);
    if (!view) throw new Error('Not something a window can show: name a place ("place:schematic"), a source file ("file:U1:main.ino"), a sub-assembly ("assembly:A3"), a part ("part:U1"), a part design ("design:custom.arm"), a manufacturing drawing ("drawing:custom.arm"), a circuit board as it is made ("board:PCB1") or Source Control ("source-control").');
    const id = viewKey(view);
    if (!this.list.some((w) => w.id === id)) {
      if ('place' in view && !fallbackPlace([...heldPlaces(this.list), view.place])) throw new Error('One place has to stay in the main window.');
      if ('file' in view && !this.store.project.parts.some((p) => p.id === view.file.partId)) throw new Error(`There is no part ${view.file.partId} in this project.`);
      if ('assembly' in view && !this.store.project.assemblies.some((a) => a.id === view.assembly)) throw new Error(`There is no sub-assembly ${view.assembly} in this project.`);
      if ('part' in view) {
        const part = this.store.project.parts.find((p) => p.id === view.part);
        if (!part) throw new Error(`There is no part ${view.part} in this project.`);
        if (part.route) throw new Error(`${view.part} is a wire: it has no shape of its own to edit — its details say what it is.`);
        const board = this.store.project.customModules.find((def) => def.id === part.moduleId)?.board;
        if (board) throw new Error(`${view.part} is board ${board.id} as its PCB makes it: it is edited in the PCB place (set_ui_state workspace "pcb", boardId "${board.id}").`);
      }
      if ('design' in view) {
        const def = this.store.project.customModules.find((m) => m.id === view.design);
        if (!def || def.board) throw new Error(`There is no editable part design "${view.design}" in this project.`);
      }
      if ('drawing' in view) {
        const def = this.store.project.customModules.find((m) => m.id === view.drawing);
        if (!def?.manufacturing || def.board || !def.solid) throw new Error(`"${view.drawing}" has no manufacturing drawing: only a part made here with an exact solid has one (a circuit board is made from its PCB).`);
      }
      if ('board' in view && !(this.store.project.boards ?? []).some((b) => b.id === view.board)) throw new Error(`There is no board ${view.board} in this project.`);
      if (this.list.length >= MAX_WINDOWS) throw new Error(`${MAX_WINDOWS} windows are open already: close one first.`);
    }
    if (!this.shell.open) throw new Error('Opening a window needs the desktop app.');
    this.shell.open(view, atCursor);
    return { id, view };
  }

  close(id: string): { closed: string } {
    const clients = [...this.clients].filter((c) => c.view && viewKey(c.view) === id);
    if (!clients.length) throw new Error(`No window "${id}" is open (the main window cannot be closed from here).`);
    for (const c of clients) c.send({ type: 'close' });
    this.shell.close?.(id);
    return { closed: id };
  }

  focus(id: string): void {
    this.shell.focus?.(id);
  }

  /**
   * Shows a place where it lives: in its own window when it has one, in the main window
   * otherwise. `focus` also brings that window forward — for a person who asked, never for an agent.
   */
  show(workspace: Workspace, opts: { origin: string; focus?: boolean; code?: CodeTarget; robot?: RobotPartsAction }): void {
    const place = placeOf(workspace);
    const goto: ServerPush = { type: 'goto', workspace, ...(opts.code ? { code: opts.code } : {}), ...(opts.robot ? { robot: opts.robot } : {}) };
    const own = [...this.clients].filter((c) => c.view && 'place' in c.view && c.view.place === place);
    if (own.length) for (const c of own) c.send(goto);
    else {
      this.store.setUi({ workspace }, opts.origin);
      // The main window follows the store by itself; told directly, it also leaves its Home page and takes the line of code.
      if (opts.focus || opts.code || opts.robot) for (const c of this.clients) if (!c.view) c.send(goto);
    }
    if (opts.focus) this.focus(own.length ? viewKey({ place }) : MAIN_WINDOW);
  }

  /** Tells the window a place lives in — its own window, else the main window — something to show there, without bringing it forward. */
  tell(workspace: Workspace, msg: ServerPush): void {
    const place = placeOf(workspace);
    const own = [...this.clients].filter((c) => c.view && 'place' in c.view && c.view.place === place);
    for (const c of own.length ? own : [...this.clients].filter((c) => !c.view)) c.send(msg);
  }

  /** Puts a window of its own back: it closes, and the main window shows what it showed. */
  dock(view: WindowView): void {
    this.close(viewKey(view));
    if ('file' in view) return this.show('code', { origin: 'window', focus: true, code: { ...view.file, line: 1 } });
    if ('place' in view) {
      this.store.setUi({ workspace: view.place }, 'window');
      return this.focus(MAIN_WINDOW);
    }
    if (isDesign(view)) return this.show('mechanical', { origin: 'window', focus: true });
    // A drawing, or a board as it is made, goes back to where it is made.
    if ('drawing' in view || 'board' in view) return this.show('build', { origin: 'window', focus: true });
    // Source Control is also a tab of the Project place.
    if ('sourceControl' in view) return this.show('project', { origin: 'window', focus: true });
    // What was edited by itself is shown in the robot again: the sub-assembly opened, or the part selected.
    this.show('assembly', { origin: 'window', focus: true });
    this.store.setUi('assembly' in view ? { focus: view.assembly } : { selection: [view.part] }, 'window');
  }
}
