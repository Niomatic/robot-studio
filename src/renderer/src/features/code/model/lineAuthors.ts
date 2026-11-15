/**
 * Who changed which line of a source file in this session: an agent or the person (brief 116 —
 * agents write most of the code, the person has to see what they did). Each new version of a
 * file is compared line by line with the one before; a line the comparison keeps keeps its
 * mark, a new or rewritten line takes the mark of whoever made this version.
 */

export type Author = 'agent' | 'me' | null;

/** Above this many line pairs only the common head and tail are matched: what is between counts as changed. */
const MAX_PAIRS = 4_000_000;

/** For each line of `after`, the index of the same line in `before`, or -1 when it is new. */
export function matchLines(before: string[], after: string[]): number[] {
  const out = new Array<number>(after.length).fill(-1);
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) out[head] = head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) {
    out[after.length - 1 - tail] = before.length - 1 - tail;
    tail++;
  }
  const a = before.slice(head, before.length - tail);
  const b = after.slice(head, after.length - tail);
  if (!a.length || !b.length || a.length * b.length > MAX_PAIRS) return out;
  // Longest common subsequence of the middle, as a table of suffix lengths.
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) out[head + j++] = head + i++;
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
    else j++;
  }
  return out;
}

/** The marks of `after`'s lines, carried over from `before` where the lines match; `who` marks the rest. */
export function carryAuthors(before: string[], marks: Author[], after: string[], who: Author): Author[] {
  return matchLines(before, after).map((from) => (from < 0 ? who : (marks[from] ?? null)));
}

/** Marks with every `who` taken off (the person has looked at what an agent did). */
export const clearAuthor = (marks: Author[], who: Exclude<Author, null>): Author[] => marks.map((m) => (m === who ? null : m));

/** The runs of lines with one mark: what the gutter draws (one-based, inclusive). */
export function runsOf(marks: Author[]): { from: number; to: number; who: Exclude<Author, null> }[] {
  const out: { from: number; to: number; who: Exclude<Author, null> }[] = [];
  marks.forEach((m, i) => {
    if (!m) return;
    const last = out[out.length - 1];
    if (last && last.who === m && last.to === i) last.to = i + 1;
    else out.push({ from: i + 1, to: i + 1, who: m });
  });
  return out;
}
