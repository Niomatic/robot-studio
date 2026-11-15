/**
 * How well a name answers what was typed into a search popup, as JetBrains matches: the
 * start of the name best, then a word inside it ("stride" in MAX_STRIDE_MM, "Leg" in bodyToLeg),
 * then anywhere, then the letters in order ("gIK" for legIK). 0: no match.
 */
export function matchScore(query: string, name: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const n = name.toLowerCase();
  if (n === q) return 6;
  if (n.startsWith(q)) return 5;
  const words = name.split(/(?=[A-Z][a-z])|[_\-. /]+/).map((w) => w.toLowerCase());
  if (words.some((w) => w.startsWith(q))) return 4;
  if (n.includes(q)) return 3;
  return humps(q, name) ? 1 : 0;
}

/**
 * The typed letters as the starts of the name's words, as JetBrains matches "lIK" to legIK or
 * "msm" to MAX_STRIDE_MM: the first letter starts a word, each next one follows the letter
 * before it or starts a later word.
 */
function humps(q: string, name: string): boolean {
  const lower = name.toLowerCase();
  const start = (i: number) => i === 0 || /[_\-. /]/.test(name[i - 1]) || (/[A-Z]/.test(name[i]) && /[a-z0-9]/.test(name[i - 1]));
  const go = (qi: number, from: number): boolean => {
    if (qi === q.length) return true;
    for (let i = from; i < name.length; i++) if (lower[i] === q[qi] && ((qi > 0 && i === from) || start(i)) && go(qi + 1, i + 1)) return true;
    return false;
  };
  return go(0, 0);
}

/** Where the typed text stands in the name, to show it in bold; null when it is not one piece of it. */
export function matchRange(query: string, name: string): [number, number] | null {
  if (!query) return null;
  const at = name.toLowerCase().indexOf(query.toLowerCase());
  return at < 0 ? null : [at, at + query.length];
}
