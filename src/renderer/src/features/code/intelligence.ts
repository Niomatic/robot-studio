import { makeLookup } from '@core/project';
import { generatePinMap, pinMapFileName } from '@core/pinmap';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { monaco } from './monaco';

interface Source { projectId: string; partId: string; path: string }
interface Reply { stale: boolean; warning?: string; source: { projectId: string; revision: number }; result: any }
const sources = new WeakMap<monaco.editor.ITextModel, Source>();
const warnings = new Set<string>();
const virtualModels = new Map<string, monaco.editor.ITextModel>();

const range = (r: any) => new monaco.Range(r.start.line + 1, r.start.character + 1, r.end.line + 1, r.end.character + 1);
const kinds = monaco.languages.CompletionItemKind;
const completionKinds = [kinds.Text, kinds.Method, kinds.Function, kinds.Constructor, kinds.Field, kinds.Variable, kinds.Class, kinds.Interface, kinds.Module, kinds.Property, kinds.Unit, kinds.Value, kinds.Enum, kinds.Keyword, kinds.Snippet, kinds.Color, kinds.File, kinds.Reference, kinds.Folder, kinds.EnumMember, kinds.Constant, kinds.Struct, kinds.Event, kinds.Operator, kinds.TypeParameter];

async function query(model: monaco.editor.ITextModel, kind: string, position: monaco.Position): Promise<Reply | null> {
  const source = sources.get(model);
  if (!source || useApp.getState().project?.id !== source.projectId) return null;
  const version = model.getVersionId();
  try {
    const reply = await client.call<Reply>('language.query', { partId: source.partId, path: source.path, kind, line: position.lineNumber, column: position.column, text: model.getValue() });
    const current = useApp.getState();
    if (model.isDisposed() || model.getVersionId() !== version || reply.stale || reply.source.projectId !== current.project?.id || reply.source.revision !== current.revision) return null;
    if (reply.warning && !warnings.has(reply.warning)) { warnings.add(reply.warning); useApp.getState().toast('info', reply.warning); }
    return reply;
  } catch (error) {
    const message = `C++ assistance: ${(error as Error).message}`;
    if (!warnings.has(message)) { warnings.add(message); useApp.getState().toast('info', message); }
    return null;
  }
}

function virtualSource(source: Source, path: string): monaco.Uri | null {
  const state = useApp.getState();
  const project = state.project;
  if (!project || project.id !== source.projectId) return null;
  let text = project.firmware.find((f) => f.partId === source.partId && f.path === path)?.content;
  if (text === undefined) {
    const lookup = makeLookup(project, (id) => state.catalog.find((m) => m.id === id));
    const part = project.parts.find((p) => p.id === source.partId);
    const def = part && lookup(part.moduleId);
    if (def && path === pinMapFileName(def)) text = generatePinMap(project, lookup, source.partId);
  }
  if (text === undefined) return null;
  const uri = monaco.Uri.from({ scheme: 'robot-source', authority: project.id, path: `/${source.partId}/${path}` });
  const key = uri.toString();
  let model = virtualModels.get(key);
  if (!model || model.isDisposed()) { model = monaco.editor.createModel(text, 'cpp', uri); virtualModels.set(key, model); }
  else if (model.getValue() !== text) model.setValue(text);
  sources.set(model, { ...source, path });
  while (virtualModels.size > 32) { const first = virtualModels.keys().next().value!; virtualModels.get(first)?.dispose(); virtualModels.delete(first); }
  return uri;
}

const registrations = [
  monaco.languages.registerCompletionItemProvider('cpp', {
    triggerCharacters: ['.', '>', ':'],
    async provideCompletionItems(model, position, _context, token) {
      const reply = await query(model, 'completion', position);
      if (!reply || token.isCancellationRequested) return { suggestions: [] };
      const items = Array.isArray(reply.result) ? reply.result : reply.result?.items ?? [];
      const word = model.getWordUntilPosition(position);
      const fallback = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
      return { incomplete: reply.result?.isIncomplete ?? false, suggestions: items.slice(0, 500).map((item: any) => ({
        label: item.label.trim(), kind: completionKinds[(item.kind ?? 1) - 1] ?? kinds.Text,
        insertText: item.textEdit?.newText ?? item.insertText ?? item.label.trim(),
        range: item.textEdit?.range ? model.validateRange(range(item.textEdit.range)) : fallback,
        detail: item.detail, filterText: item.filterText, sortText: item.sortText,
        documentation: typeof item.documentation === 'string' ? item.documentation : item.documentation?.value,
        ...(item.additionalTextEdits ? { additionalTextEdits: item.additionalTextEdits.map((edit: any) => ({ range: model.validateRange(range(edit.range)), text: edit.newText })) } : {}),
      })) };
    },
  }),
  monaco.languages.registerDefinitionProvider('cpp', {
    async provideDefinition(model, position, token) {
      const source = sources.get(model);
      const reply = await query(model, 'definition', position);
      if (!source || !reply || token.isCancellationRequested) return [];
      const external = (reply.result ?? []).find((item: any) => item.external);
      if (external) useApp.getState().toast('info', `Definition is in a toolchain header: ${external.uri}. Only project files can be opened here.`);
      return (reply.result ?? []).flatMap((item: any) => {
        const uri = item.path && virtualSource(source, item.path);
        return uri ? [{ uri, range: new monaco.Range(item.line, item.column, item.line, item.column + 1) }] : [];
      });
    },
  }),
  monaco.languages.registerHoverProvider('cpp', {
    async provideHover(model, position, token) {
      const reply = await query(model, 'hover', position);
      if (!reply?.result?.contents || token.isCancellationRequested) return null;
      const content = reply.result.contents;
      const values = Array.isArray(content) ? content : [content];
      return { contents: values.map((item: any) => ({ value: typeof item === 'string' ? item : item.language ? ['```' + item.language, item.value, '```'].join('\n') : item.value, isTrusted: false })), ...(reply.result.range ? { range: model.validateRange(range(reply.result.range)) } : {}) };
    },
  }),
  monaco.editor.registerEditorOpener({ openCodeEditor(_editor, resource, selection) {
    if (resource.scheme !== 'robot-source' || resource.authority !== useApp.getState().project?.id) return false;
    const [, partId, ...path] = resource.path.split('/');
    const line = selection && ('lineNumber' in selection ? selection.lineNumber : selection.startLineNumber);
    useApp.getState().openCode({ partId, path: path.join('/'), line: line || 1 });
    return true;
  } }),
];

/** Attaches semantics to an existing editor without changing its layout, theme or save path. */
export function attachIntelligence(editor: monaco.editor.IStandaloneCodeEditor, partId: string, path: string): () => void {
  const model = editor.getModel();
  const projectId = useApp.getState().project?.id;
  if (!model || !projectId) return () => undefined;
  sources.set(model, { projectId, partId, path });
  let timer: number;
  let disposed = false;
  const schedule = (delay = 600) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const reply = await query(model, 'diagnostics', new monaco.Position(1, 1));
      if (disposed || model.isDisposed() || !reply) return;
      if (reply.result.pending) { schedule(400); return; }
      monaco.editor.setModelMarkers(model, 'clangd', reply.result.diagnostics.map((item: any) => ({
        ...model.validateRange(range(item.range)), message: item.message, source: 'clangd',
        severity: item.severity === 1 ? monaco.MarkerSeverity.Error : item.severity === 2 ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Info,
      })));
    }, delay);
  };
  const changes = model.onDidChangeContent(() => schedule());
  // MCP edits to headers, pin maps or the controller target also invalidate semantics.
  const projectChanges = useApp.subscribe((next, previous) => {
    if (next.project?.id === projectId && next.project !== previous.project) {
      monaco.editor.setModelMarkers(model, 'clangd', []);
      schedule();
    }
  });
  schedule(150);
  return () => { disposed = true; window.clearTimeout(timer); changes.dispose(); projectChanges(); sources.delete(model); if (!model.isDisposed()) monaco.editor.setModelMarkers(model, 'clangd', []); };
}

if (import.meta.hot) import.meta.hot.dispose(() => { registrations.forEach((r) => r.dispose()); virtualModels.forEach((m) => m.dispose()); });
