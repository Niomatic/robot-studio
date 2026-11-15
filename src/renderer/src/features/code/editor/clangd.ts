import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { monaco } from '../monaco';
import { sourceOf } from './sources';

/** What the server's clangd bridge answers (src/server/language): the result, and whether it still fits the project. */
export interface Reply<T = any> {
  stale: boolean;
  warning?: string;
  source: { projectId: string; revision: number };
  result: T;
}

export type QueryKind =
  | 'completion' | 'definition' | 'hover' | 'diagnostics' | 'references' | 'symbols' | 'highlights' | 'signature' | 'format'
  | 'actions' | 'inlayHints' | 'semanticTokens' | 'folding' | 'typeDefinition' | 'implementation' | 'prepareRename';

/** A position or range as the server takes it (one-based). */
export interface At {
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
}

const warnings = new Set<string>();

/** Says something once per session: the same warning does not come back on every keystroke. */
export function warnOnce(text: string): void {
  if (warnings.has(text)) return;
  warnings.add(text);
  useApp.getState().toast('info', text);
}

/**
 * Asks clangd about a model's file, sending the text as the editor has it. Null when the
 * model is not a C++ source of the open project, or when the answer came back for text or a
 * project that has changed since (it would point at the wrong place).
 */
export async function query<T = any>(model: monaco.editor.ITextModel, kind: QueryKind, at: At = { line: 1, column: 1 }, extra: Record<string, unknown> = {}): Promise<Reply<T> | null> {
  const source = sourceOf(model);
  if (!source || model.getLanguageId() !== 'cpp' || useApp.getState().project?.id !== source.projectId) return null;
  const version = model.getVersionId();
  try {
    const reply = await client.call<Reply<T>>('language.query', { partId: source.partId, path: source.path, kind, ...at, ...extra, text: model.getValue() });
    const now = useApp.getState();
    if (model.isDisposed() || model.getVersionId() !== version || reply.stale || reply.source.projectId !== now.project?.id || reply.source.revision !== now.revision) return null;
    if (reply.warning) warnOnce(reply.warning);
    return reply;
  } catch (error) {
    warnOnce(`C++ assistance: ${(error as Error).message}`);
    return null;
  }
}

/** A one-based range of the server as Monaco's. */
export const toRange = (r: { line: number; column: number; endLine?: number; endColumn?: number }): monaco.Range =>
  new monaco.Range(r.line, r.column, r.endLine ?? r.line, r.endColumn ?? r.column);

/** An LSP (zero-based) range as Monaco's. */
export const lspRange = (r: { start: { line: number; character: number }; end: { line: number; character: number } }): monaco.Range =>
  new monaco.Range(r.start.line + 1, r.start.character + 1, r.end.line + 1, r.end.character + 1);
