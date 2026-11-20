/**
 * The part of YAML that a program writes when it dumps plain data — nested mappings and lists by indentation, lists
 * and mappings in brackets (over several lines), plain and quoted scalars — which is what an exported policy's
 * description is written in. Anything else of YAML (anchors, tags, block text, several documents) is refused, never
 * guessed at: a description that is not read is said to be not read.
 *
 * shortcut: a subset reader instead of a YAML library; take the `yaml` package when a file of a person's own, or of
 * another writer, has to be read.
 */

interface Line {
  indent: number;
  text: string;
  /** 1-based, for what a refusal says. */
  at: number;
}

const refuse = (line: Line | undefined, why: string): never => {
  throw new Error(`This YAML is not read${line ? ` (line ${line.at})` : ''}: ${why}.`);
};

/** Whether every bracket opened outside quotes is closed again. */
function balanced(text: string): boolean {
  let depth = 0;
  let quote = '';
  for (const c of text) {
    if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
  }
  return depth <= 0 && !quote;
}

function scalar(raw: string): unknown {
  const text = raw.trim();
  if (text === '' || text === '~' || text === 'null') return null;
  if (text === 'true' || text === 'false') return text === 'true';
  if (text.startsWith("'") && text.endsWith("'") && text.length >= 2) return text.slice(1, -1).replace(/''/g, "'");
  if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) {
    try {
      return JSON.parse(text) as string;
    } catch {
      return text.slice(1, -1);
    }
  }
  if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(text)) return Number(text);
  if (/^[&*!|>]/.test(text)) throw new Error(`This YAML is not read: "${text.slice(0, 20)}" uses a part of YAML that is not supported.`);
  return text;
}

/** Where the key of "key: value" ends: the first colon outside quotes and brackets that a space or the end follows. */
function colon(text: string): number {
  let quote = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
    else if (c === ':' && !depth && (i === text.length - 1 || text[i + 1] === ' ')) return i;
  }
  return -1;
}

/** A value in brackets: "[a, [b, c]]", "{k: v}". */
function flow(text: string): unknown {
  let i = 0;
  const space = () => {
    while (text[i] === ' ') i++;
  };
  const item = (): unknown => {
    space();
    if (text[i] === '[') {
      i++;
      const list: unknown[] = [];
      for (space(); text[i] !== ']'; space()) {
        if (i >= text.length) throw new Error('This YAML is not read: a list in brackets is not closed.');
        list.push(item());
        space();
        if (text[i] === ',') i++;
      }
      i++;
      return list;
    }
    if (text[i] === '{') {
      i++;
      const map: Record<string, unknown> = {};
      for (space(); text[i] !== '}'; space()) {
        if (i >= text.length) throw new Error('This YAML is not read: a mapping in brackets is not closed.');
        const key = String(plain(':'));
        if (text[i] !== ':') throw new Error('This YAML is not read: a mapping in brackets has a key without a value.');
        i++;
        map[key] = item();
        space();
        if (text[i] === ',') i++;
      }
      i++;
      return map;
    }
    return plain('');
  };
  /** A scalar up to the next comma or closing bracket (or `stop`), quotes kept whole. */
  const plain = (stop: string): unknown => {
    const from = i;
    let quote = '';
    for (; i < text.length; i++) {
      const c = text[i]!;
      if (quote) quote = c === quote ? '' : quote;
      else if (c === '"' || c === "'") quote = c;
      else if (c === ',' || c === ']' || c === '}' || (stop && c === stop)) break;
    }
    return scalar(text.slice(from, i));
  };
  const value = item();
  space();
  if (i < text.length) throw new Error('This YAML is not read: something follows a value in brackets.');
  return value;
}

const value = (text: string): unknown => (text.startsWith('[') || text.startsWith('{') ? flow(text) : scalar(text));

/** The lines that say something, a value in brackets that runs over several lines joined into one. */
function lines(source: string): Line[] {
  const out: Line[] = [];
  const raw = source.split(/\r?\n/);
  for (let n = 0; n < raw.length; n++) {
    const full = raw[n]!;
    if (!full.trim() || full.trim().startsWith('#')) continue;
    if (/^\s*\t/.test(full)) refuse({ indent: 0, text: full, at: n + 1 }, 'it is indented with tabs');
    if (/^(---|\.\.\.)\s*$/.test(full)) {
      if (out.length) refuse({ indent: 0, text: full, at: n + 1 }, 'it holds more than one document');
      continue;
    }
    const line: Line = { indent: full.length - full.trimStart().length, text: full.trim(), at: n + 1 };
    while (!balanced(line.text)) {
      if (++n >= raw.length) refuse(line, 'a value in brackets is not closed');
      line.text += ` ${raw[n]!.trim()}`;
    }
    out.push(line);
  }
  return out;
}

/** Reads plain data written as YAML. Throws, in words, when the text uses more of YAML than this reads. */
export function parseYamlLite(source: string): unknown {
  const all = lines(source);
  let i = 0;

  const entry = (line: Line, text: string, indent: number, into: Record<string, unknown>): void => {
    const at = colon(text);
    if (at < 0) refuse(line, `"${text.slice(0, 30)}" is neither "key: value" nor a list item`);
    const key = String(scalar(text.slice(0, at)));
    const rest = text.slice(at + 1).trim();
    if (rest) into[key] = value(rest);
    else {
      const next = all[i];
      // A list may sit at its key's own indentation; anything else nested is indented further.
      into[key] = next && (next.indent > indent || (next.indent === indent && isItem(next))) ? block(next.indent) : null;
    }
  };
  const isItem = (line: Line): boolean => line.text === '-' || line.text.startsWith('- ');

  const block = (indent: number): unknown => {
    const first = all[i]!;
    if (isItem(first)) {
      const list: unknown[] = [];
      while (i < all.length && all[i]!.indent === indent && isItem(all[i]!)) {
        const line = all[i++]!;
        const text = line.text.slice(1).trim();
        if (!text) list.push(all[i] && all[i]!.indent > indent ? block(all[i]!.indent) : null);
        else if (!text.startsWith('[') && !text.startsWith('{') && colon(text) >= 0) {
          // A mapping that starts on the dash's own line: its other keys stand under its first.
          const map: Record<string, unknown> = {};
          const inner = indent + (line.text.length - text.length);
          entry(line, text, inner, map);
          while (i < all.length && all[i]!.indent === inner && !isItem(all[i]!)) {
            const more = all[i++]!;
            entry(more, more.text, inner, map);
          }
          list.push(map);
        } else list.push(value(text));
      }
      return list;
    }
    const map: Record<string, unknown> = {};
    while (i < all.length && all[i]!.indent === indent && !isItem(all[i]!)) {
      const line = all[i++]!;
      entry(line, line.text, indent, map);
    }
    return map;
  };

  if (!all.length) return null;
  const root = block(all[0]!.indent);
  if (i < all.length) refuse(all[i], 'its indentation does not line up');
  return root;
}
