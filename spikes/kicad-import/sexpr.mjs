// Candidate (b): a generic, lossless reader of KiCad's s-expression files (.kicad_pcb, .kicad_sch,
// .kicad_mod, .kicad_sym). It knows no KiCad token, so a newer format cannot stop it; every node keeps
// the text around it, so an unchanged tree prints back byte for byte, and an edit changes only the
// nodes it touches. The meaning of the tokens stays KiCad's (typed views are built on top: board.mjs).
//
// A list is { items, pre, close }: `pre` is the text before its "(", `close` the text before its ")".
// An atom is its raw text as a string when it is preceded by the usual separator — nothing for the
// head of a list, one space otherwise — and { raw, pre } when not. That keeps an 86 MB board small.

const WS = new Set([32, 9, 10, 13]);

export function parse(text) {
  const root = { items: [], pre: '', close: '' };
  const stack = [root];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const start = i;
    while (i < n && WS.has(text.charCodeAt(i))) i++;
    const pre = text.slice(start, i);
    if (i >= n) { root.close = pre; break; }
    const top = stack[stack.length - 1];
    const c = text.charCodeAt(i);
    if (c === 40) { // (
      const list = { items: [], pre, close: '' };
      top.items.push(list);
      stack.push(list);
      i++;
    } else if (c === 41) { // )
      if (stack.length === 1) throw new Error(`Unbalanced ")" at ${i}`);
      top.close = pre;
      stack.pop();
      i++;
    } else {
      let j = i;
      if (c === 34) { // a quoted string: up to the next unescaped quote
        j++;
        while (j < n) {
          const d = text.charCodeAt(j);
          if (d === 92) j += 2; else if (d === 34) { j++; break; } else j++;
        }
        if (j > n) throw new Error(`Unterminated string at ${i}`);
      } else {
        while (j < n) {
          const d = text.charCodeAt(j);
          if (WS.has(d) || d === 40 || d === 41) break;
          j++;
        }
      }
      const raw = text.slice(i, j);
      const usual = top.items.length === 0 ? '' : ' ';
      top.items.push(pre === usual ? raw : { raw, pre });
      i = j;
    }
  }
  if (stack.length !== 1) throw new Error('Unbalanced "(": the file ends inside a list');
  return root;
}

/** Exactly the text that was read, with any edits in place. */
export function print(root) {
  const out = [];
  const emit = (node, index) => {
    if (typeof node === 'string') { out.push(index === 0 ? '' : ' ', node); return; }
    if (node.items === undefined) { out.push(node.pre, node.raw); return; }
    out.push(node.pre ?? (index === 0 ? '' : ' '), '(');
    node.items.forEach(emit);
    out.push(node.close ?? '', ')');
  };
  root.items.forEach(emit);
  out.push(root.close);
  return out.join('');
}

/** The same tree in a fresh layout of our own (tabs, one list per line): what new nodes are written in. */
export function format(root) {
  const out = [];
  const emit = (node, depth) => {
    const raw = rawOf(node);
    if (raw !== undefined) { out.push(' ', raw); return; }
    const simple = node.items.every((item) => rawOf(item) !== undefined);
    out.push(depth ? '\n' + '\t'.repeat(depth) : '', '(');
    node.items.forEach((item, index) => {
      const atom = rawOf(item);
      if (atom !== undefined) out.push(index === 0 ? '' : ' ', atom);
      else emit(item, depth + 1);
    });
    out.push(simple ? ')' : '\n' + '\t'.repeat(depth) + ')');
  };
  root.items.forEach((node) => emit(node, 0));
  return out.join('') + '\n';
}

// ── reading the tree ──
export const rawOf = (node) => (typeof node === 'string' ? node : node.items === undefined ? node.raw : undefined);
export const isList = (node) => typeof node === 'object' && node.items !== undefined;
export function value(node) {
  const raw = rawOf(node);
  if (raw === undefined) return undefined;
  return raw.charCodeAt(0) === 34 ? raw.slice(1, -1).replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c)) : raw;
}
export const head = (list) => (isList(list) ? value(list.items[0]) : undefined);
export const lists = (list, name) => list.items.filter((item) => isList(item) && (name === undefined || head(item) === name));
export const first = (list, name) => list.items.find((item) => isList(item) && head(item) === name);
export const values = (list) => list.items.slice(1).map(value);
export const number = (list, index = 1) => Number(value(list?.items[index]));

// ── changing it ──
export function quote(text) {
  return '"' + String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
}
/** A new list; it has no text around it, so it is printed in the usual separators. */
export function list(name, ...items) {
  return { items: [name, ...items.map((item) => (typeof item === 'number' ? String(item) : item))], pre: undefined, close: undefined };
}
