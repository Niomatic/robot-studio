import type { ClangdClient, ClangdDiagnostics } from './ClangdClient';
import type { LanguageFile } from './LanguageWorkspace';
import { toActions, toFolding, toFormat, toHighlights, toInlayHints, toLocations, toPrepareRename, toSymbols } from './results';

/** Everything Robot Studio asks clangd about a source file. Positions are one-based; `text` is optional unsaved editor text. */
export const CODE_QUERY_KINDS = [
  'completion', 'definition', 'hover', 'diagnostics', 'references', 'symbols', 'highlights', 'signature', 'format', 'actions',
  'inlayHints', 'semanticTokens', 'folding', 'typeDefinition', 'implementation', 'prepareRename',
] as const;
export type CodeQueryKind = (typeof CODE_QUERY_KINDS)[number];

export interface CodeQuery {
  partId: string;
  path: string;
  kind: CodeQueryKind;
  line: number;
  column: number;
  /** The end of a range (actions, inlayHints); inlayHints default to the whole file. */
  endLine?: number;
  endColumn?: number;
  text?: string;
}

interface Position { line: number; character: number }

/** A source file open in clangd at one version, ready to be asked about. */
export interface OpenFile {
  client: ClangdClient;
  file: LanguageFile;
  files: LanguageFile[];
  text: string;
  lines: string[];
  version: number;
  position: Position;
  /** The end position asked for, if any (zero-based). */
  end?: Position;
  /** clangd's document symbols, asked for before every request (the preamble barrier). */
  symbols: unknown;
  published?: ClangdDiagnostics;
}

const wholeFile = (lines: string[]) => ({ start: { line: 0, character: 0 }, end: { line: lines.length - 1, character: lines[lines.length - 1].replace(/\r$/, '').length } });

/** The answer to one kind of question, mapped by results.ts (completion, hover and signature help stay as clangd gives them). */
export async function answer(kind: CodeQueryKind, f: OpenFile): Promise<unknown> {
  const textDocument = { uri: f.file.uri };
  const params = { textDocument, position: f.position };
  switch (kind) {
    case 'diagnostics':
      return f.published?.version === f.version ? { pending: false, diagnostics: f.published.diagnostics } : { pending: true, diagnostics: [] };
    case 'symbols':
      return toSymbols(f.symbols);
    case 'definition':
    case 'typeDefinition':
    case 'implementation':
      return toLocations(await f.client.request(`textDocument/${kind}`, params), f.files);
    case 'references':
      return toLocations(await f.client.request('textDocument/references', { ...params, context: { includeDeclaration: true } }), f.files);
    case 'highlights':
      return toHighlights(await f.client.request('textDocument/documentHighlight', params));
    case 'signature':
      return (await f.client.request('textDocument/signatureHelp', params)) ?? null;
    case 'format':
      return toFormat(f.text, await f.client.request('textDocument/formatting', { textDocument, options: { tabSize: 2, insertSpaces: true } }));
    case 'actions': {
      const range = { start: f.position, end: f.end ?? f.position };
      // Fix-its are matched to the diagnostics clangd published for this very version.
      const diagnostics = f.published?.version === f.version ? f.published.diagnostics.filter((d) => d.range.start.line <= range.end.line && d.range.end.line >= range.start.line) : [];
      return toActions(await f.client.request('textDocument/codeAction', { textDocument, range, context: { diagnostics } }), f.files);
    }
    case 'inlayHints':
      return toInlayHints(await f.client.request('textDocument/inlayHint', { textDocument, range: f.end ? { start: f.position, end: f.end } : wholeFile(f.lines) }));
    case 'semanticTokens': {
      const tokens = await f.client.request<{ data?: number[] } | null>('textDocument/semanticTokens/full', { textDocument });
      return { legend: f.client.semanticLegend, data: tokens?.data ?? [] };
    }
    case 'folding':
      return toFolding(await f.client.request('textDocument/foldingRange', { textDocument }));
    case 'prepareRename':
      return toPrepareRename(await f.client.request('textDocument/prepareRename', params), f.text, f.position);
    case 'completion':
    case 'hover':
      return f.client.request(`textDocument/${kind}`, params);
  }
}
