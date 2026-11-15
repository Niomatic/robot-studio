import { codeOutline } from '@/features/project/codeOutline';

/**
 * What a source file holds, as the Structure tool window, the breadcrumbs and the popups show
 * it: from clangd's document symbols for C++ (exact, nested), from a light reading for the rest.
 */

export type SymbolKind = 'fn' | 'type' | 'ns' | 'field' | 'var' | 'const' | 'macro';

export interface SymbolRow {
  name: string;
  detail?: string;
  kind: SymbolKind;
  /** One-based, inclusive. */
  line: number;
  endLine: number;
  /** How deep in the file's nesting. */
  level: number;
}

/** clangd's answer to `symbols` (src/server/language/results.ts). */
export interface ServerSymbol {
  name: string;
  detail?: string;
  kind: number;
  line: number;
  endLine: number;
  selectionLine: number;
  children?: ServerSymbol[];
}

/** LSP SymbolKind → ours. */
function kindOf(lsp: number): SymbolKind {
  if (lsp === 2 || lsp === 3 || lsp === 4) return 'ns';
  if (lsp === 5 || lsp === 10 || lsp === 11 || lsp === 23 || lsp === 26) return 'type';
  if (lsp === 6 || lsp === 9 || lsp === 12) return 'fn';
  if (lsp === 7 || lsp === 8) return 'field';
  if (lsp === 14 || lsp === 22) return 'const';
  return 'var';
}

/** The tree flattened in reading order. */
export function fromServer(symbols: ServerSymbol[], level = 0): SymbolRow[] {
  return symbols.flatMap((s) => {
    const kind = /^[A-Z][A-Z0-9_]+$/.test(s.name) && kindOf(s.kind) === 'var' ? 'const' : kindOf(s.kind);
    return [{ name: s.name, ...(s.detail ? { detail: s.detail } : {}), kind, line: s.selectionLine ?? s.line, endLine: s.endLine, level }, ...fromServer(s.children ?? [], level + 1)];
  });
}

/** A light reading of the file when no language server answers: its functions, types and constants. */
export function fromText(path: string, text: string): SymbolRow[] {
  const o = codeOutline(path, text);
  const total = text.split('\n').length;
  const rows: Omit<SymbolRow, 'endLine' | 'level'>[] = [
    ...o.types.map((t) => ({ name: t.name, kind: 'type' as const, line: t.line })),
    ...o.functions.map((f) => ({ name: f.name, detail: `(${f.args})`, kind: 'fn' as const, line: f.line })),
    ...o.constants.map((c) => ({ name: c.name, detail: c.value, kind: 'const' as const, line: c.line })),
  ].sort((a, b) => a.line - b.line);
  return rows.map((r, i) => ({ ...r, endLine: Math.max(r.line, (rows[i + 1]?.line ?? total + 1) - 1), level: 0 }));
}

/** The symbols a line is in, outermost first (the breadcrumbs). */
export function enclosing(rows: SymbolRow[], line: number): SymbolRow[] {
  return rows.filter((r) => (r.kind === 'fn' || r.kind === 'type' || r.kind === 'ns') && r.line <= line && line <= r.endLine).sort((a, b) => a.level - b.level || a.line - b.line);
}

export const KIND_LETTER: Record<SymbolKind, string> = { fn: 'f', type: 'S', ns: 'N', field: 'f', var: 'v', const: 'c', macro: '#' };
