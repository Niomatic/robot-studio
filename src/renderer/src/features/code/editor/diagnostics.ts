import { useApp } from '@/state/store';
import { monaco } from '../monaco';
import { query, toRange } from './clangd';
import { sourceOf } from './sources';

type Diagnostic = { range: { start: { line: number; character: number }; end: { line: number; character: number } }; message: string; severity?: number; source?: string; code?: string | number };

/**
 * clangd's live messages for one model, as markers under the text: asked for a moment after
 * the text stops changing, and again when another file, the wiring or the controller's target
 * changes (an agent's edit of a header changes what is wrong here).
 */
export function attachDiagnostics(model: monaco.editor.ITextModel): () => void {
  const source = sourceOf(model);
  if (!source || model.getLanguageId() !== 'cpp') return () => undefined;
  let timer = 0;
  let disposed = false;
  const schedule = (delay = 600) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const reply = await query<{ pending: boolean; diagnostics: Diagnostic[] }>(model, 'diagnostics');
      if (disposed || model.isDisposed() || !reply) return;
      if (reply.result.pending) return schedule(400);
      monaco.editor.setModelMarkers(model, 'clangd', reply.result.diagnostics.map((d) => ({
        ...model.validateRange(toRange({ line: d.range.start.line + 1, column: d.range.start.character + 1, endLine: d.range.end.line + 1, endColumn: d.range.end.character + 1 })),
        message: d.message, source: 'clangd', ...(d.code !== undefined ? { code: String(d.code) } : {}),
        severity: d.severity === 1 ? monaco.MarkerSeverity.Error : d.severity === 2 ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Info,
      })));
    }, delay);
  };
  const changes = model.onDidChangeContent(() => schedule());
  const projectChanges = useApp.subscribe((next, previous) => {
    if (next.project?.id === source.projectId && next.project !== previous.project) schedule();
  });
  schedule(150);
  return () => {
    disposed = true;
    window.clearTimeout(timer);
    changes.dispose();
    projectChanges();
    if (!model.isDisposed()) monaco.editor.setModelMarkers(model, 'clangd', []);
  };
}
