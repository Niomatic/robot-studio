import { create } from 'zustand';
import { dispatch, useApp } from '@/state/store';
import { carryAuthors, clearAuthor, type Author } from '../model/lineAuthors';
import type { SymbolRow } from '../model/symbols';
import { refKey, sameRef, type SourceRef } from '../editor/sources';
import { TOOL_WINDOWS, toolWindow, type Side, type ToolId } from './toolWindows';

/**
 * The Code place's own state (brief 116): open tabs and the one shown, the tool windows and
 * their sizes, bookmarks, where navigation has been, what Find last found, which popup is up,
 * and who changed which line in this session. Window state, not project data: the layout is
 * remembered in this browser, tabs and bookmarks per project.
 */

export interface Located extends SourceRef {
  line: number;
  column: number;
}

export interface FindItem extends Located {
  endColumn?: number;
  text: string;
}

export interface FindResults {
  title: string;
  items: FindItem[];
}

export type SearchTab = 'All' | 'Files' | 'Symbols' | 'Actions';

export type Popup =
  | { kind: 'search'; tab: SearchTab }
  | { kind: 'recent' }
  | { kind: 'structure' }
  | { kind: 'findInFiles'; query: string }
  | { kind: 'rename'; at: Located; name: string }
  | { kind: 'interpreter' }
  | { kind: 'deploy'; partId: string }
  | null;

/** Who changed which line of a file, and what an agent's latest change replaced (to put it back). */
export interface FileAuthors {
  marks: Author[];
  /** The text before the first change by an agent the person has not looked at yet. */
  beforeAgent?: string;
  /** The text right after the agent's latest change. */
  afterAgent?: string;
  agentAt?: number;
}

interface CodeState {
  projectId: string | null;
  tabs: SourceRef[];
  active: SourceRef | null;
  recent: SourceRef[];
  open: Record<Side, ToolId | null>;
  lastTool: ToolId | null;
  sizes: Record<Side, number>;
  bookmarks: Located[];
  back: Located[];
  forward: Located[];
  lastEdit: Located | null;
  caret: { line: number; column: number };
  /** A place the editor is asked to show; the nonce lets the same place be asked for twice. */
  reveal: (Located & { nonce: number }) | null;
  find: FindResults | null;
  popup: Popup;
  authors: Record<string, FileAuthors>;
  /** What the open file holds (Structure, breadcrumbs, File Structure). */
  symbols: { key: string; rows: SymbolRow[] } | null;

  openFile(ref: SourceRef, at?: { line: number; column?: number }): void;
  closeTab(ref: SourceRef): void;
  setCaret(line: number, column: number): void;
  noteEdit(): void;
  toggleTool(id: ToolId): void;
  showTool(id: ToolId): void;
  hideSide(side: Side): void;
  hideAll(): void;
  setSize(side: Side, px: number): void;
  toggleBookmark(): void;
  goBack(): void;
  goForward(): void;
  goLastEdit(): void;
  setFind(find: FindResults | null): void;
  setPopup(popup: Popup): void;
  markSeen(ref: SourceRef): void;
  /** Puts back what the file held before an agent's latest changes; false when the person has edited it since. */
  undoAgent(ref: SourceRef): Promise<boolean>;
}

const LAYOUT_KEY = 'rs-code-layout';
const MIN: Record<Side, number> = { left: 200, right: 240, bottom: 120 };

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window: the layout is not remembered */ }
}

const layout = load(LAYOUT_KEY, { open: { left: 'project', bottom: null, right: null } as Record<Side, ToolId | null>, sizes: { left: 260, bottom: 220, right: 300 } as Record<Side, number> });

const here = (s: CodeState): Located | null => (s.active ? { ...s.active, ...s.caret } : null);

export const useCode = create<CodeState>((set, get) => ({
  projectId: null,
  tabs: [],
  active: null,
  recent: [],
  open: layout.open,
  lastTool: layout.open.left ?? null,
  sizes: layout.sizes,
  bookmarks: [],
  back: [],
  forward: [],
  lastEdit: null,
  caret: { line: 1, column: 1 },
  reveal: null,
  find: null,
  popup: null,
  authors: {},
  symbols: null,

  openFile(ref, at) {
    const s = get();
    const from = here(s);
    const moved = !sameRef(s.active, ref) || (at && Math.abs(at.line - s.caret.line) > 3);
    set({
      tabs: s.tabs.some((t) => sameRef(t, ref)) ? s.tabs : [...s.tabs, ref],
      active: ref,
      recent: [ref, ...s.recent.filter((r) => !sameRef(r, ref))].slice(0, 30),
      ...(from && moved ? { back: [...s.back, from].slice(-50), forward: [] } : {}),
      ...(at ? { reveal: { ...ref, line: at.line, column: at.column ?? 1, nonce: Date.now() } } : {}),
    });
    useApp.getState().select([ref.partId]);
  },
  closeTab(ref) {
    const s = get();
    const i = s.tabs.findIndex((t) => sameRef(t, ref));
    if (i < 0) return;
    const tabs = s.tabs.filter((_, k) => k !== i);
    set({ tabs, ...(sameRef(s.active, ref) ? { active: tabs[Math.min(i, tabs.length - 1)] ?? null } : {}) });
  },
  setCaret(line, column) {
    set({ caret: { line, column } });
  },
  noteEdit() {
    const at = here(get());
    if (at) set({ lastEdit: at });
  },
  toggleTool(id) {
    const side = toolWindow(id).side;
    set((s) => ({ open: { ...s.open, [side]: s.open[side] === id ? null : id }, lastTool: id }));
  },
  showTool(id) {
    const side = toolWindow(id).side;
    set((s) => ({ open: { ...s.open, [side]: id }, lastTool: id }));
  },
  hideSide(side) {
    set((s) => ({ open: { ...s.open, [side]: null } }));
  },
  hideAll() {
    set({ open: { left: null, bottom: null, right: null } });
  },
  setSize(side, px) {
    set((s) => ({ sizes: { ...s.sizes, [side]: Math.max(MIN[side], Math.round(px)) } }));
  },
  toggleBookmark() {
    const at = here(get());
    if (!at) return;
    set((s) => {
      const on = s.bookmarks.some((b) => sameRef(b, at) && b.line === at.line);
      return { bookmarks: on ? s.bookmarks.filter((b) => !(sameRef(b, at) && b.line === at.line)) : [...s.bookmarks, { ...at, column: 1 }] };
    });
  },
  goBack() {
    const s = get();
    const to = s.back[s.back.length - 1];
    const from = here(s);
    if (!to) return;
    set({ back: s.back.slice(0, -1), ...(from ? { forward: [...s.forward, from] } : {}) });
    travel(to);
  },
  goForward() {
    const s = get();
    const to = s.forward[s.forward.length - 1];
    const from = here(s);
    if (!to) return;
    set({ forward: s.forward.slice(0, -1), ...(from ? { back: [...s.back, from] } : {}) });
    travel(to);
  },
  goLastEdit() {
    const at = get().lastEdit;
    if (at) get().openFile(at, at);
  },
  setFind(find) {
    set({ find });
  },
  setPopup(popup) {
    set({ popup });
  },
  markSeen(ref) {
    const key = refKey(ref);
    set((s) => {
      const a = s.authors[key];
      return a ? { authors: { ...s.authors, [key]: { marks: clearAuthor(a.marks, 'agent') } } } : {};
    });
  },
  async undoAgent(ref) {
    const a = get().authors[refKey(ref)];
    const text = useApp.getState().project?.firmware.find((f) => f.partId === ref.partId && f.path === ref.path)?.content;
    if (!a?.beforeAgent || text !== a.afterAgent) return false;
    const ok = await dispatch({ type: 'firmware.write', partId: ref.partId, path: ref.path, content: a.beforeAgent });
    if (ok) get().markSeen(ref);
    return !!ok;
  },
}));

/** Moves to a place without recording it as a new step of the history. */
function travel(to: Located): void {
  const s = useCode.getState();
  useCode.setState({
    tabs: s.tabs.some((t) => sameRef(t, to)) ? s.tabs : [...s.tabs, to],
    active: { partId: to.partId, path: to.path },
    reveal: { ...to, nonce: Date.now() },
  });
}

// The layout is remembered in this browser; tabs and bookmarks per project.
useCode.subscribe((s, p) => {
  if (s.open !== p.open || s.sizes !== p.sizes) save(LAYOUT_KEY, { open: s.open, sizes: s.sizes });
  if (s.projectId && (s.tabs !== p.tabs || s.active !== p.active || s.bookmarks !== p.bookmarks)) save(`rs-code:${s.projectId}`, { tabs: s.tabs, active: s.active, bookmarks: s.bookmarks });
});

/** Who changed which line: every new version of a file is compared with the one before it. */
useApp.subscribe((next, prev) => {
  const project = next.project;
  if (!project) return;
  const code = useCode.getState();
  if (project.id !== code.projectId) {
    const kept = load(`rs-code:${project.id}`, { tabs: [] as SourceRef[], active: null as SourceRef | null, bookmarks: [] as Located[] });
    const exists = (r: SourceRef | null) => !!r && (project.firmware.some((f) => f.partId === r.partId && f.path === r.path) || project.parts.some((p) => p.id === r.partId));
    useCode.setState({ projectId: project.id, tabs: kept.tabs.filter(exists), active: exists(kept.active) ? kept.active : null, bookmarks: kept.bookmarks.filter(exists), recent: [], back: [], forward: [], lastEdit: null, find: null, authors: {} });
    return;
  }
  if (project === prev.project || !prev.project || prev.project.id !== project.id) return;
  const who: Author = next.projectOrigin === 'mcp' ? 'agent' : 'me';
  const before = new Map(prev.project.firmware.map((f) => [refKey(f), f.content]));
  let authors: Record<string, FileAuthors> | null = null;
  for (const file of project.firmware) {
    const key = refKey(file);
    const old = before.get(key) ?? '';
    if (old === file.content) continue;
    authors ??= { ...useCode.getState().authors };
    const a = authors[key] ?? { marks: [] };
    const oldLines = old ? old.split('\n') : [];
    const marks = carryAuthors(oldLines, a.marks.length === oldLines.length ? a.marks : oldLines.map(() => null), file.content.split('\n'), who);
    authors[key] = who === 'agent' ? { marks, beforeAgent: a.beforeAgent ?? old, afterAgent: file.content, agentAt: Date.now() } : { ...a, marks };
  }
  if (authors) useCode.setState({ authors });
});

export const sideOf = (id: ToolId): Side => toolWindow(id).side;
export const toolsOn = (side: Side) => TOOL_WINDOWS.filter((t) => t.side === side);
