/**
 * Structural sharing of plain data (what a project is: objects, arrays, strings, numbers,
 * booleans, null). A project arrives whole after every change; nearly all of it is what it
 * was. `shared(prev, next)` is `next` told with the objects of `prev` wherever the two say
 * the same — so whoever compares by identity (a memoized drawing, an analysis that keeps
 * its answer while its inputs are the same objects) sees only what really changed.
 */

type Plain = Record<string, unknown>;

const isObject = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The items of a list by their `id`, when every one of them has one of its own: a part keeps its object when another is added before it. */
function byId(list: unknown[]): Map<unknown, unknown> | null {
  const map = new Map<unknown, unknown>();
  for (const item of list) {
    if (!isObject(item) || typeof item.id !== 'string' || map.has(item.id)) return null;
    map.set(item.id, item);
  }
  return map;
}

/** `next`, with everything in it that equals its counterpart in `prev` being that counterpart; `prev` itself when nothing differs. Neither is changed. */
export function shared<T>(prev: unknown, next: T): T {
  // The same object, or the same value to the last bit: 0 and -0 are told apart, so what comes out says exactly what `next` says.
  if (Object.is(prev, next)) return next;
  if (Array.isArray(next)) {
    if (!Array.isArray(prev)) return next;
    const ids = next.length && isObject(next[0]) && typeof next[0].id === 'string' ? byId(prev) : null;
    let same = prev.length === next.length;
    const out = next.map((item, i) => {
      const kept = shared(ids ? ids.get((item as Plain | null)?.id) : prev[i], item);
      if (!Object.is(kept, prev[i])) same = false;
      return kept;
    });
    return (same ? prev : out) as T;
  }
  if (isObject(next)) {
    if (!isObject(prev)) return next;
    const keys = Object.keys(next);
    let same = keys.length === Object.keys(prev).length;
    const out: Plain = {};
    for (const key of keys) {
      const kept = shared(prev[key], next[key]);
      out[key] = kept;
      if (!Object.is(kept, prev[key]) || !(key in prev)) same = false;
    }
    return (same ? prev : out) as T;
  }
  return next;
}

/**
 * A copy of plain data that shares nothing with the original: what a command changes without touching the
 * project it was given. For a project this is several times faster than structuredClone, which every command
 * paid for. Anything that is not a plain object or a list (there is none in a project) is copied by structuredClone.
 */
export function clonePlain<T>(value: T): T {
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) out[i] = clonePlain(value[i]);
    return out as T;
  }
  if (typeof value !== 'object' || value === null) return value;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return structuredClone(value);
  const out: Plain = {};
  for (const key of Object.keys(value)) out[key] = clonePlain((value as Plain)[key]);
  return out as T;
}
