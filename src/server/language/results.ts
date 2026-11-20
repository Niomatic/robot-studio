import { fileURLToPath } from 'node:url';

/**
 * clangd's answers in the shape the Code place and agents use: one-based positions, project
 * paths instead of URIs, edits applied to text. Pure; nothing here talks to clangd.
 */

interface Position { line: number; character: number }
interface Range { start: Position; end: Position }
export interface LspTextEdit { range: Range; newText: string }
/** A source file of the controller's workspace, as LanguageWorkspace prepared it. */
export interface WorkspaceFile { path: string; uri: string; text: string }

export interface CodeRange { line: number; column: number; endLine: number; endColumn: number }
export type CodeLocation = ({ path: string } & CodeRange) | { external: true; uri: string; line: number; column: number };
export interface CodeSymbol extends CodeRange { name: string; detail?: string; kind: number; selectionLine: number; selectionColumn: number; children: CodeSymbol[] }
export type CodeEdit = CodeRange & { text: string };
export interface CodeAction { title: string; kind?: string; isPreferred?: boolean; edits: ({ path: string } & CodeEdit)[] }
export interface CodeInlayHint { line: number; column: number; label: string; kind?: number; paddingLeft?: boolean; paddingRight?: boolean }

/** A file URI as one key per file: Windows paths compare without case. */
export function uriKey(uri: string): string | null {
  try {
    const path = fileURLToPath(uri);
    return process.platform === 'win32' ? path.toLowerCase() : path;
  } catch { return null; }
}

const fileOf = <F extends { uri: string }>(uri: string, files: F[]): F | undefined => {
  const key = uriKey(uri);
  return key ? files.find((f) => uriKey(f.uri) === key) : undefined;
};

const isRange = (value: unknown): value is Range => {
  const r = value as Range | null;
  return !!r && typeof r.start?.line === 'number' && typeof r.start?.character === 'number' && typeof r.end?.line === 'number' && typeof r.end?.character === 'number';
};

export const toRange = (r: Range): CodeRange => ({ line: r.start.line + 1, column: r.start.character + 1, endLine: r.end.line + 1, endColumn: r.end.character + 1 });

/** Location, Location[] or LocationLink[] (definition, references, implementation …). */
export function toLocations(result: unknown, files: { path: string; uri: string }[]): CodeLocation[] {
  const items = result == null ? [] : Array.isArray(result) ? result : [result];
  return items.flatMap((raw): CodeLocation[] => {
    const item = raw as { uri?: string; targetUri?: string; range?: Range; targetSelectionRange?: Range };
    const uri = item.uri ?? item.targetUri;
    const range = item.targetSelectionRange ?? item.range;
    if (!uri || !isRange(range)) return [];
    const file = fileOf(uri, files);
    return [file ? { path: file.path, ...toRange(range) } : { external: true, uri, line: range.start.line + 1, column: range.start.character + 1 }];
  });
}

/** DocumentSymbol[] (a tree), or the older flat SymbolInformation[]. */
export function toSymbols(result: unknown): CodeSymbol[] {
  if (!Array.isArray(result)) return [];
  return result.flatMap((raw): CodeSymbol[] => {
    const item = raw as { name?: string; detail?: string; kind?: number; range?: Range; selectionRange?: Range; location?: { range?: Range }; children?: unknown[] };
    const range = item.range ?? item.location?.range;
    if (typeof item.name !== 'string' || !isRange(range)) return [];
    const selection = isRange(item.selectionRange) ? item.selectionRange : range;
    return [{
      name: item.name, ...(item.detail ? { detail: item.detail } : {}), kind: item.kind ?? 0, ...toRange(range),
      selectionLine: selection.start.line + 1, selectionColumn: selection.start.character + 1, children: toSymbols(item.children ?? []),
    }];
  });
}

export function toHighlights(result: unknown): (CodeRange & { kind?: number })[] {
  if (!Array.isArray(result)) return [];
  return result.flatMap((raw) => {
    const item = raw as { range?: Range; kind?: number };
    return isRange(item.range) ? [{ ...toRange(item.range), ...(item.kind ? { kind: item.kind } : {}) }] : [];
  });
}

/** Where each line starts; LSP ends a line at \n, \r\n or \r. */
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\r' && text[i + 1] === '\n') i++;
    if (text[i] === '\n' || text[i] === '\r') starts.push(i + 1);
  }
  return starts;
}

function offsetOf(text: string, starts: number[], p: Position): number {
  if (p.line >= starts.length) return text.length;
  const start = starts[p.line];
  let end = p.line + 1 < starts.length ? starts[p.line + 1] : text.length;
  while (end > start && (text[end - 1] === '\n' || text[end - 1] === '\r')) end--;
  return Math.min(start + Math.max(0, p.character), end);
}

/** Applies LSP edits to the text they were computed on. Edits at one place keep their order. */
export function applyEdits(text: string, edits: LspTextEdit[]): string {
  const starts = lineStarts(text);
  const spans = edits.map((edit, index) => {
    if (!isRange(edit?.range) || typeof edit.newText !== 'string') throw new Error('clangd sent an edit without a range or text.');
    return { from: offsetOf(text, starts, edit.range.start), to: offsetOf(text, starts, edit.range.end), text: edit.newText, index };
  });
  spans.sort((a, b) => b.from - a.from || b.index - a.index);
  let out = text;
  for (const span of spans) out = out.slice(0, span.from) + span.text + out.slice(Math.max(span.from, span.to));
  return out;
}

export const toEdits = (edits: LspTextEdit[]): CodeEdit[] => edits.map((edit) => ({ ...toRange(edit.range), text: edit.newText }));

export function toFormat(text: string, result: unknown): { text: string; edits: CodeEdit[] } {
  const edits = Array.isArray(result) ? (result as LspTextEdit[]) : [];
  return { text: applyEdits(text, edits), edits: toEdits(edits) };
}

/** The text edits of a WorkspaceEdit by project path; anything else (another file, a file to create) is `outside`. */
export function workspaceEdits(edit: unknown, files: { path: string; uri: string }[]): { byPath: Map<string, LspTextEdit[]>; outside: string[] } {
  const byPath = new Map<string, LspTextEdit[]>();
  const outside: string[] = [];
  const add = (uri: string, edits: unknown) => {
    const file = fileOf(uri, files);
    if (!file) { outside.push(uri); return; }
    byPath.set(file.path, [...(byPath.get(file.path) ?? []), ...(Array.isArray(edits) ? edits as LspTextEdit[] : [])]);
  };
  const workspace = (edit ?? {}) as { changes?: Record<string, unknown>; documentChanges?: unknown[] };
  for (const [uri, edits] of Object.entries(workspace.changes ?? {})) add(uri, edits);
  for (const raw of workspace.documentChanges ?? []) {
    const change = raw as { kind?: string; uri?: string; textDocument?: { uri?: string }; edits?: unknown };
    if (change.textDocument?.uri) add(change.textDocument.uri, change.edits);
    else outside.push(`${change.kind ?? 'resource'} ${change.uri ?? ''}`.trim());
  }
  return { byPath, outside };
}

/** Code actions that only edit project files; commands and actions on other files are dropped. */
export function toActions(result: unknown, files: { path: string; uri: string }[]): CodeAction[] {
  if (!Array.isArray(result)) return [];
  return result.flatMap((raw): CodeAction[] => {
    const item = raw as { title?: string; kind?: string; isPreferred?: boolean; edit?: unknown };
    if (typeof item.title !== 'string' || !item.edit) return [];
    const { byPath, outside } = workspaceEdits(item.edit, files);
    const edits = [...byPath].flatMap(([path, list]) => toEdits(list).map((e) => ({ path, ...e })));
    if (outside.length || !edits.length) return [];
    return [{ title: item.title, ...(item.kind ? { kind: item.kind } : {}), ...(item.isPreferred ? { isPreferred: true } : {}), edits }];
  });
}

export function toInlayHints(result: unknown): CodeInlayHint[] {
  if (!Array.isArray(result)) return [];
  return result.flatMap((raw): CodeInlayHint[] => {
    const item = raw as { position?: Position; label?: string | { value?: string }[]; kind?: number; paddingLeft?: boolean; paddingRight?: boolean };
    if (!item.position) return [];
    const label = typeof item.label === 'string' ? item.label : (item.label ?? []).map((part) => part.value ?? '').join('');
    if (!label) return [];
    return [{
      line: item.position.line + 1, column: item.position.character + 1, label,
      ...(item.kind ? { kind: item.kind } : {}), ...(item.paddingLeft ? { paddingLeft: true } : {}), ...(item.paddingRight ? { paddingRight: true } : {}),
    }];
  });
}

export function toFolding(result: unknown): { startLine: number; endLine: number; kind?: string }[] {
  if (!Array.isArray(result)) return [];
  return result.flatMap((raw) => {
    const item = raw as { startLine?: number; endLine?: number; kind?: string };
    return typeof item.startLine === 'number' && typeof item.endLine === 'number' ? [{ startLine: item.startLine + 1, endLine: item.endLine + 1, ...(item.kind ? { kind: item.kind } : {}) }] : [];
  });
}

/** Range | { range, placeholder } | { defaultBehavior } | null — with the name under the cursor as the placeholder. */
export function toPrepareRename(result: unknown, text: string, at: Position): (CodeRange & { placeholder: string }) | null {
  if (!result) return null;
  const item = result as { range?: Range; placeholder?: string; defaultBehavior?: boolean };
  const range = isRange(result) ? result : item.range;
  if (isRange(range)) {
    const starts = lineStarts(text);
    const placeholder = item.placeholder ?? text.slice(offsetOf(text, starts, range.start), offsetOf(text, starts, range.end));
    return { ...toRange(range), placeholder };
  }
  if (item.defaultBehavior) {
    const line = text.split(/\r\n|\n|\r/)[at.line] ?? '';
    let from = at.character, to = at.character;
    while (from > 0 && /\w/.test(line[from - 1])) from--;
    while (to < line.length && /\w/.test(line[to])) to++;
    return from === to ? null : { line: at.line + 1, column: from + 1, endLine: at.line + 1, endColumn: to + 1, placeholder: line.slice(from, to) };
  }
  return null;
}

/**
 * The files a rename rewrites, whole. Refuses a rename that reaches outside the controller's
 * files or into the pin map generated from the schematic.
 */
export function renameFiles(edit: unknown, files: WorkspaceFile[], generated: { path: string; follows: string }[]): { files: { path: string; content: string }[]; edits: number } {
  const { byPath, outside } = workspaceEdits(edit, files);
  if (outside.length) throw new Error(`This name is also used outside the project's files (${outside.slice(0, 3).join(', ')}): it comes from the toolchain and cannot be renamed here.`);
  const made = generated.find((g) => byPath.has(g.path));
  if (made) throw new Error(`This name is defined in ${made.path}, which is generated from ${made.follows}. Change it there instead, and ${made.path} follows.`);
  if (!byPath.size) throw new Error('clangd found nothing to rename at this position.');
  let edits = 0;
  const out = [...byPath].map(([path, list]) => {
    edits += list.length;
    return { path, content: applyEdits(files.find((f) => f.path === path)!.text, list) };
  });
  return { files: out.sort((a, b) => a.path.localeCompare(b.path)), edits };
}
