/**
 * Find in Files: text (or a regular expression) across the controllers' source files.
 * Pure — no language server; lines and columns are one-based, columns in UTF-16 units.
 */

export interface SourceFile { partId: string; path: string; content: string }
export interface CodeSearchOptions { query: string; matchCase?: boolean; wholeWord?: boolean; regex?: boolean; limit?: number }
export interface CodeSearchHit { partId: string; path: string; line: number; column: number; length: number; text: string }

export const MAX_SEARCH_HITS = 500;
const TEXT_WIDTH = 240;

/** The expression a search runs; refuses an empty query and a regular expression that does not parse. */
export function searchPattern(o: CodeSearchOptions): RegExp {
  if (typeof o.query !== 'string' || !o.query) throw new Error('Give the text to search for.');
  if (o.query.length > 500) throw new Error('The search text is too long (limit 500 characters).');
  const body = o.regex ? o.query : o.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const source = o.wholeWord ? `\\b(?:${body})\\b` : body;
  try {
    return new RegExp(source, o.matchCase ? 'g' : 'gi');
  } catch (error) {
    throw new Error(`"${o.query}" is not a valid regular expression: ${(error as Error).message}`);
  }
}

/** The text shown for a hit: the line, or a window of it around the match when the line is long. */
function excerpt(line: string, index: number): string {
  if (line.length <= TEXT_WIDTH) return line;
  const from = Math.max(0, Math.min(index - 60, line.length - TEXT_WIDTH));
  return `${from ? '…' : ''}${line.slice(from, from + TEXT_WIDTH)}${from + TEXT_WIDTH < line.length ? '…' : ''}`;
}

export function searchCode(files: SourceFile[], o: CodeSearchOptions): { hits: CodeSearchHit[]; truncated: boolean } {
  const pattern = searchPattern(o);
  const limit = Math.max(1, Math.min(MAX_SEARCH_HITS, Math.floor(o.limit ?? MAX_SEARCH_HITS)));
  const hits: CodeSearchHit[] = [];
  for (const file of files) {
    const lines = file.content.split(/\r\n|\n|\r/);
    for (let i = 0; i < lines.length; i++) {
      pattern.lastIndex = 0;
      for (let m = pattern.exec(lines[i]); m; m = pattern.exec(lines[i])) {
        // An empty match finds nothing to show; step past it.
        if (!m[0].length) { pattern.lastIndex++; continue; }
        if (hits.length === limit) return { hits, truncated: true };
        hits.push({ partId: file.partId, path: file.path, line: i + 1, column: m.index + 1, length: m[0].length, text: excerpt(lines[i], m.index) });
      }
    }
  }
  return { hits, truncated: false };
}
