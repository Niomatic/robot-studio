/**
 * What a source file holds, read the way a person skims it: what it says it is for, what it
 * brings in, what it defines. A light reading of what is written at the top level in the
 * usual way — not a compiler: a definition written unusually is simply not listed.
 */

export type CodeLanguage = 'cpp' | 'python' | 'text';

/** A paragraph of a comment; `pre` keeps a line that was indented as written (a command, an example). */
export interface Paragraph {
  text: string;
  pre?: boolean;
}

export interface CodeOutline {
  language: CodeLanguage;
  /** The comment the file opens with. */
  about: Paragraph[];
  lines: number;
  /** What it brings in: `#include`, `import`. `local` — a file of the project, not a library. */
  includes: { name: string; local: boolean }[];
  functions: { name: string; args: string; line: number; doc: string | null }[];
  types: { name: string; kind: string; line: number }[];
  constants: { name: string; value: string; line: number }[];
}

export const codeLanguage = (path: string): CodeLanguage => (/\.py$/i.test(path) ? 'python' : /\.(ino|h|hh|hpp|c|cc|cpp|cxx)$/i.test(path) ? 'cpp' : 'text');

const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'return', 'else', 'do', 'sizeof', 'catch', 'case', 'defined']);
const short = (value: string, max = 42): string => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);

/** Comment lines as paragraphs: a blank line ends one, an indented line stands alone. */
function paragraphs(lines: string[]): Paragraph[] {
  const out: Paragraph[] = [];
  let open: string[] = [];
  const close = () => {
    if (open.length) out.push({ text: open.join(' ') });
    open = [];
  };
  for (const line of lines) {
    if (!line.trim()) close();
    else if (/^\s{2,}/.test(line)) {
      close();
      out.push({ text: line.trim(), pre: true });
    } else open.push(line.trim());
  }
  close();
  return out;
}

/** The text of `//` lines, or of a `/* … *\/` block, with the markers taken off. */
const lineComment = (line: string): string => line.replace(/^\s*\/\/+ ?/, '');
const blockLine = (line: string): string => line.replace(/^\s*\/\*+\s?|\*+\/\s*$/g, '').replace(/^\s*\* ?/, '');

/** The comment just above line `i`, as one sentence or two. */
function docAbove(lines: string[], i: number): string | null {
  const taken: string[] = [];
  let j = i - 1;
  if (/\*\/\s*$/.test(lines[j] ?? '')) {
    while (j >= 0 && !/\/\*/.test(lines[j])) taken.unshift(blockLine(lines[j--]));
    if (j >= 0) taken.unshift(blockLine(lines[j]));
  } else while (j >= 0 && /^\s*\/\//.test(lines[j])) taken.unshift(lineComment(lines[j--]));
  const text = taken.join(' ').replace(/\s+/g, ' ').trim();
  return text || null;
}

/** A line with its comments taken off (`inBlock`: a block comment was open at its start); strings stay. */
function stripComments(line: string, inBlock: boolean): { code: string; inBlock: boolean } {
  let code = '';
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inBlock) {
      if (c === '*' && line[i + 1] === '/') {
        inBlock = false;
        i++;
      }
    } else if (quote) {
      code += c;
      if (c === '\\') code += line[++i] ?? '';
      else if (c === quote) quote = null;
    } else if (c === '/' && line[i + 1] === '/') break;
    else if (c === '/' && line[i + 1] === '*') {
      inBlock = true;
      i++;
    } else {
      if (c === '"' || c === "'") quote = c;
      code += c;
    }
  }
  return { code, inBlock };
}

const blankStrings = (code: string): string => code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');

function outlineCpp(lines: string[]): CodeOutline {
  const outline: CodeOutline = { language: 'cpp', about: [], lines: lines.length, includes: [], functions: [], types: [], constants: [] };

  // The comment it opens with, after an include guard or a #pragma.
  let i = 0;
  while (i < lines.length && (!lines[i].trim() || /^\s*#\s*(pragma|ifndef|define)\b/.test(lines[i]))) i++;
  const head: string[] = [];
  if (/^\s*\/\*/.test(lines[i] ?? '')) {
    for (; i < lines.length; i++) {
      head.push(blockLine(lines[i]));
      if (/\*\//.test(lines[i])) break;
    }
  } else for (; i < lines.length && /^\s*\/\//.test(lines[i]); i++) head.push(lineComment(lines[i]));
  outline.about = paragraphs(head);

  // What braces are open: only inside namespaces is a line still at the top level.
  const open: ('ns' | 'other')[] = [];
  let inBlock = false;
  let pendingNamespace = false;
  lines.forEach((raw, index) => {
    const stripped = stripComments(raw, inBlock);
    inBlock = stripped.inBlock;
    const code = stripped.code;
    const bare = blankStrings(code);
    const top = open.every((kind) => kind === 'ns');
    let opens: 'ns' | 'other' = pendingNamespace ? 'ns' : 'other';
    if (top) {
      const include = /^\s*#\s*include\s*([<"])([^>"]+)[>"]/.exec(code);
      const define = /^\s*#\s*define\s+([A-Za-z_]\w*)\s+(.+)$/.exec(code);
      const constant = /^\s*(?:static\s+)?(?:constexpr|const)\s+[\w:<>\s*&]+?\s*\b([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*=\s*([^;]+);/.exec(code);
      const type = /^\s*(?:typedef\s+)?(struct|class|enum(?:\s+class)?|union|namespace)\s+([A-Za-z_]\w*)/.exec(bare);
      const fn = /^\s*(?:template\s*<[^>]*>\s*)?(?:[\w:<>,*&]+\s+)+[*&]*\s*([A-Za-z_][\w:~]*)\s*\(([^;]*)\)\s*(?:const\s*)?(?:override\s*)?(\{.*)?$/.exec(bare);
      if (include) outline.includes.push({ name: include[2], local: include[1] === '"' });
      else if (define) outline.constants.push({ name: define[1], value: short(define[2].trim()), line: index + 1 });
      else if (type) {
        if (type[1] === 'namespace') opens = 'ns';
        else outline.types.push({ name: type[2], kind: type[1].replace(/\s+class$/, ''), line: index + 1 });
      } else if (constant) outline.constants.push({ name: constant[1], value: short(constant[2].trim()), line: index + 1 });
      else if (fn && !KEYWORDS.has(fn[1]) && (fn[3] !== undefined || /^\s*\{/.test(lines[index + 1] ?? ''))) {
        outline.functions.push({ name: fn[1], args: fn[2].trim(), line: index + 1, doc: docAbove(lines, index) });
      }
    }
    let first = true;
    for (const c of bare) {
      if (c === '{') {
        open.push(first ? opens : 'other');
        first = false;
      } else if (c === '}') open.pop();
    }
    // `namespace x` with its brace on the next line.
    pendingNamespace = top && first && opens === 'ns';
  });
  return outline;
}

function outlinePython(lines: string[]): CodeOutline {
  const outline: CodeOutline = { language: 'python', about: [], lines: lines.length, includes: [], functions: [], types: [], constants: [] };

  let i = 0;
  while (i < lines.length && (!lines[i].trim() || /^#!|^#.*coding[:=]/.test(lines[i]))) i++;
  const head: string[] = [];
  const quote = /^\s*[rRuU]?("""|''')/.exec(lines[i] ?? '');
  if (quote) {
    const mark = quote[1];
    const first = lines[i].slice(lines[i].indexOf(mark) + 3);
    if (first.includes(mark)) head.push(first.slice(0, first.indexOf(mark)));
    else {
      head.push(first);
      for (i++; i < lines.length && !lines[i].includes(mark); i++) head.push(lines[i]);
      if (i < lines.length) head.push(lines[i].slice(0, lines[i].indexOf(mark)));
    }
  } else for (; i < lines.length && /^\s*#/.test(lines[i]); i++) head.push(lines[i].replace(/^\s*#+ ?/, ''));
  outline.about = paragraphs(head);

  lines.forEach((line, index) => {
    const fn = /^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\((.*)\)\s*(?:->\s*[^:]+)?:/.exec(line);
    const type = /^class\s+([A-Za-z_]\w*)/.exec(line);
    const constant = /^([A-Z][A-Z0-9_]*)\s*(?::\s*[^=]+)?=\s*(.+?)\s*(?:#.*)?$/.exec(line);
    const plain = /^import\s+(.+)$/.exec(line);
    const from = /^from\s+(\S+)\s+import\b/.exec(line);
    if (fn) {
      const next = lines[index + 1]?.trim() ?? '';
      const doc = /^[rRuU]?("""|''')/.test(next) ? next.replace(/^[rRuU]?("""|''')/, '').replace(/("""|''').*$/, '').trim() : null;
      const comment = lines[index - 1]?.match(/^#\s?(.*)$/)?.[1] ?? null;
      outline.functions.push({ name: fn[1], args: fn[2].trim(), line: index + 1, doc: doc || comment });
    } else if (type) outline.types.push({ name: type[1], kind: 'class', line: index + 1 });
    else if (constant) outline.constants.push({ name: constant[1], value: short(constant[2]), line: index + 1 });
    else if (plain) for (const name of plain[1].replace(/#.*$/, '').split(',')) outline.includes.push({ name: name.trim().split(/\s+as\s+/)[0], local: false });
    else if (from) outline.includes.push({ name: from[1], local: from[1].startsWith('.') });
  });
  return outline;
}

export function codeOutline(path: string, text: string): CodeOutline {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const language = codeLanguage(path);
  if (language === 'cpp') return outlineCpp(lines);
  if (language === 'python') return outlinePython(lines);
  return { language, about: [], lines: lines.length, includes: [], functions: [], types: [], constants: [] };
}
