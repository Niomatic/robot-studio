import { programSteps } from '@core/programFlow';
import { makeLookup } from '@core/project';
import { client } from '@/state/api';
import { request, useApp } from '@/state/store';
import { KEYMAP } from '../model/keymap';
import type { monaco } from '../monaco';
import type { Saver } from '../useDebouncedSave';
import { query } from '../editor/clangd';
import { ensureModel, type SourceRef } from '../editor/sources';
import { useCode } from './codeStore';
import { isToolId, toolWindow } from './toolWindows';

/**
 * Everything the Code place can do, by name: the keys, the toolbar, Find Action and the
 * menus all run these, so one action does the same thing whichever way it is asked for.
 */

/** The editor and the saver of the place while it is shown (one of each). */
export const place: { editor: monaco.editor.IStandaloneCodeEditor | null; saver: Saver | null } = { editor: null, saver: null };

const toast = (text: string) => useApp.getState().toast('info', text);

/** The controller of the open tab, with its module. */
function controller() {
  const s = useApp.getState();
  const active = useCode.getState().active;
  if (!s.project || !active) return null;
  const part = s.project.parts.find((p) => p.id === active.partId);
  const def = part && makeLookup(s.project, (id) => s.catalog.find((m) => m.id === id))(part.moduleId);
  return part && def?.programmable ? { part, def } : null;
}

/** Usages of the name at the caret, from clangd, into the Find tool window. */
async function findUsages(): Promise<void> {
  const editor = place.editor;
  const model = editor?.getModel();
  const at = editor?.getPosition();
  const active = useCode.getState().active;
  if (!model || !at || !active) return;
  if (model.getLanguageId() !== 'cpp') return toast('Find Usages needs the C++ language server; Python has none yet.');
  const word = model.getWordAtPosition(at)?.word;
  const reply = await query<{ path?: string; line: number; column: number; endColumn?: number }[]>(model, 'references', { line: at.lineNumber, column: at.column });
  if (!reply) return;
  const items = (reply.result ?? []).flatMap((r) => {
    const ref = r.path ? { partId: active.partId, path: r.path } : null;
    const m = ref && ensureModel(ref);
    return ref && m ? [{ ...ref, line: r.line, column: r.column, endColumn: r.endColumn, text: m.getLineContent(r.line) }] : [];
  });
  useCode.getState().setFind({ title: `Usages of ${word ?? 'this'} · ${items.length} in ${new Set(items.map((i) => i.path)).size} files`, items });
  useCode.getState().showTool('find');
}

/** Shift+F6: asks clangd whether the name at the caret can be renamed, then opens the small rename popup. */
async function startRename(): Promise<void> {
  const editor = place.editor;
  const model = editor?.getModel();
  const at = editor?.getPosition();
  const active = useCode.getState().active;
  if (!model || !at || !active) return;
  if (model.getLanguageId() !== 'cpp') return toast('Rename needs the C++ language server; Python has none yet.');
  const reply = await query<{ placeholder: string } | null>(model, 'prepareRename', { line: at.lineNumber, column: at.column });
  if (!reply) return;
  if (!reply.result) return toast('There is no name here that can be renamed.');
  useCode.getState().setPopup({ kind: 'rename', at: { ...active, line: at.lineNumber, column: at.column }, name: reply.result.placeholder });
}

/** Renames across the controller's files, as one step of the project's history. */
export async function rename(at: SourceRef & { line: number; column: number }, newName: string): Promise<void> {
  place.saver?.flush();
  try {
    const done = await client.call<{ edits: number; files: string[] }>('language.rename', { partId: at.partId, path: at.path, line: at.line, column: at.column, newName });
    toast(`Renamed in ${done.edits} ${done.edits === 1 ? 'place' : 'places'} of ${done.files.join(', ')}. Ctrl+Z puts it back.`);
  } catch (error) {
    useApp.getState().toast('error', (error as Error).message);
  }
}

function build(): void {
  const c = controller();
  if (!c) return toast('Open a controller\'s file to build it.');
  place.saver?.flush();
  useCode.getState().showTool('build');
  void request('firmware.build', { partId: c.part.id });
}

/** Shift+F10: uploads when every step before it is done; otherwise shows the steps, so the missing one is plain. */
function upload(): void {
  const c = controller();
  const fw = useApp.getState().firmware;
  if (!c || !fw) return toast('Open a controller\'s file to upload it.');
  place.saver?.flush();
  useCode.getState().showTool('build');
  const steps = programSteps(c.part, c.def, fw);
  const step = steps.find((s) => s.id === 'upload');
  if (fw.job || !step || step.state === 'blocked') return toast(fw.job ? 'Something is already running.' : 'Finish the steps in Build first — the first one that is not done says what is missing.');
  void request('firmware.upload', { partId: c.part.id });
}

const ACTIONS: Record<string, () => void | Promise<void>> = {
  searchEverywhere: () => useCode.getState().setPopup({ kind: 'search', tab: 'All' }),
  findAction: () => useCode.getState().setPopup({ kind: 'search', tab: 'Actions' }),
  gotoFile: () => useCode.getState().setPopup({ kind: 'search', tab: 'Files' }),
  gotoSymbol: () => useCode.getState().setPopup({ kind: 'search', tab: 'Symbols' }),
  recentFiles: () => useCode.getState().setPopup({ kind: 'recent' }),
  fileStructure: () => useCode.getState().setPopup({ kind: 'structure' }),
  findInFiles: () => {
    const editor = place.editor;
    const selected = editor?.getSelection() && !editor.getSelection()!.isEmpty() ? editor.getModel()?.getValueInRange(editor.getSelection()!) : undefined;
    const word = editor?.getPosition() ? editor.getModel()?.getWordAtPosition(editor.getPosition()!)?.word : undefined;
    useCode.getState().setPopup({ kind: 'findInFiles', query: (selected && !selected.includes('\n') ? selected : word) ?? '' });
  },
  back: () => useCode.getState().goBack(),
  forward: () => useCode.getState().goForward(),
  lastEdit: () => useCode.getState().goLastEdit(),
  selectIn: () => useCode.getState().showTool('project'),
  findUsages,
  rename: startRename,
  toggleBookmark: () => useCode.getState().toggleBookmark(),
  build,
  upload,
  hideAll: () => useCode.getState().hideAll(),
  lastTool: () => {
    const s = useCode.getState();
    if (s.lastTool) s.toggleTool(s.lastTool);
  },
  hideActive: () => {
    const s = useCode.getState();
    const side = (['bottom', 'right', 'left'] as const).find((x) => s.open[x]);
    if (side) s.hideSide(side);
  },
  closeTab: () => {
    const s = useCode.getState();
    if (s.active) s.closeTab(s.active);
  },
  keymap: () => {
    window.dispatchEvent(new CustomEvent('rs:code-keymap'));
  },
};

/** Runs an action of the place, or a command of the editor (a keymap row with `editor`). */
export function runAction(id: string): void {
  if (id.startsWith('tool:')) {
    const tool = id.slice(5);
    if (isToolId(tool)) useCode.getState().toggleTool(tool);
    return;
  }
  const action = ACTIONS[id];
  if (action) {
    void action();
    return;
  }
  const editor = place.editor;
  if (!editor) return;
  editor.focus();
  editor.trigger('keyboard', id, null);
}

/** What Find Action lists: every row of the keymap, then every command of the editor that has a name. */
export function actionList(): { id: string; label: string; keys?: string }[] {
  const ours = KEYMAP.map((b) => ({ id: b.id, label: b.id.startsWith('tool:') ? `${toolWindow(b.id.slice(5) as never).name} tool window` : b.label, keys: b.keys[0] }));
  const known = new Set(ours.map((a) => a.id));
  const editor = (place.editor?.getSupportedActions() ?? []).filter((a) => a.label && !known.has(a.id)).map((a) => ({ id: a.id, label: a.label }));
  return [...ours, { id: 'keymap', label: 'Keymap — every key of the Code place' }, ...editor];
}
