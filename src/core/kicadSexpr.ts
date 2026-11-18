/**
 * KiCad's s-expression files (.kicad_sym, .kicad_mod, .kicad_sch) read as plain nested lists (brief 166, S3d): a list is an
 * array, an atom its text — a quoted string unquoted and unescaped. It knows no KiCad token, so a newer file does not stop it;
 * what the tokens mean is the readers' (kicadLibrary.ts). Pure.
 */
export type Sx = string | Sx[];

const WS = new Set([32, 9, 10, 13]);

export function parseSx(text: string): Sx[] {
  const root: Sx[] = [], stack: Sx[][] = [root];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text.charCodeAt(i);
    if (WS.has(c)) { i++; continue; }
    if (c === 40) { const list: Sx[] = []; stack[stack.length - 1].push(list); stack.push(list); i++; continue; }
    if (c === 41) { if (stack.length === 1) throw new Error(`A ")" with no "(" at ${i}.`); stack.pop(); i++; continue; }
    if (c === 34) {
      let j = i + 1, out = '';
      while (j < n) {
        const d = text.charCodeAt(j);
        if (d === 92) { const e = text[j + 1]; out += e === 'n' ? '\n' : e === 't' ? '\t' : e ?? ''; j += 2; }
        else if (d === 34) break;
        else { out += text[j]; j++; }
      }
      if (j >= n) throw new Error(`A string that does not end, at ${i}.`);
      stack[stack.length - 1].push(out);
      i = j + 1;
      continue;
    }
    let j = i;
    while (j < n) { const d = text.charCodeAt(j); if (WS.has(d) || d === 40 || d === 41) break; j++; }
    stack[stack.length - 1].push(text.slice(i, j));
    i = j;
  }
  if (stack.length !== 1) throw new Error('The file ends inside a list.');
  return root;
}

export const isList = (node: Sx | undefined): node is Sx[] => Array.isArray(node);
/** The first child list with this head. */
export const child = (node: Sx[], key: string): Sx[] | undefined => node.find((item): item is Sx[] => isList(item) && item[0] === key);
/** Every child list with this head. */
export const children = (node: Sx[], key: string): Sx[][] => node.filter((item): item is Sx[] => isList(item) && item[0] === key);
/** The numbers after a child's head: (at 1.27 -2.54 90) → [1.27, -2.54, 90]. */
export const numbersOf = (node: Sx[], key: string): number[] | undefined => child(node, key)?.slice(1).filter((item): item is string => typeof item === 'string').map(Number);
/** A property's value: (property "Footprint" "Package_SO:…" …). */
export const property = (node: Sx[], name: string): string | undefined => children(node, 'property').find((item) => item[1] === name)?.[2] as string | undefined;
