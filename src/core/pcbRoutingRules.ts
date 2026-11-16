/** Physical dimensions in mm; pair polarity is explicit and never inferred from a net name. */
export interface PcbRoutingTarget { target: number; tolerance: number }
export interface PcbDifferentialPair {
  id: string;
  name: string;
  positiveNetId: string;
  negativeNetId: string;
  width: number;
  gap: number;
  viaGap: number;
}
export interface PcbRoutingRules {
  pairs: PcbDifferentialPair[];
  lengthTargets: (PcbRoutingTarget & { netId: string })[];
  pairTargets: { pairId: string; length?: PcbRoutingTarget; skew?: PcbRoutingTarget }[];
}

function object(value: unknown, keys: string[], label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) throw new Error(`${label} contains unsupported fields or is not an object.`);
}
function number(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label} must be between ${min} and ${max} mm.`);
  return value;
}
function identity(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 256) throw new Error(`${label} needs a nonempty identity of at most 256 characters.`);
  return value;
}
function array(value: unknown, label: string): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 1024) throw new Error(`${label} must contain at most 1024 entries.`);
  return value;
}
function target(value: unknown, skew = false): PcbRoutingTarget {
  object(value, ['target', 'tolerance'], 'PCB tuning target');
  return { target: number(value.target, skew ? -2147.483647 : 0, skew ? 2147.483647 : 1_000_000, 'Tuning target'), tolerance: number(value.tolerance, 0, 2147.483647, 'Tuning tolerance') };
}

/** Format validation is independent of board membership; commands validate references separately. */
export function normalizePcbRoutingRules(value: unknown): PcbRoutingRules {
  object(value, ['pairs', 'lengthTargets', 'pairTargets'], 'PCB routing rules');
  const ids = new Set<string>(), assigned = new Set<string>();
  const pairs = array(value.pairs, 'Differential pairs').map((pair): PcbDifferentialPair => {
    object(pair, ['id', 'name', 'positiveNetId', 'negativeNetId', 'width', 'gap', 'viaGap'], 'Differential pair');
    const id = identity(pair.id, 'Pair');
    if (!/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(id) || ids.has(id)) throw new Error('Differential pair IDs must be unique and contain 1–64 letters, digits, dots, dashes or underscores.');
    ids.add(id);
    const positiveNetId = identity(pair.positiveNetId, 'Positive net'), negativeNetId = identity(pair.negativeNetId, 'Negative net');
    if (positiveNetId === negativeNetId || assigned.has(positiveNetId) || assigned.has(negativeNetId)) throw new Error('Each differential-pair member must be a distinct net belonging to only one pair.');
    assigned.add(positiveNetId); assigned.add(negativeNetId);
    const name = pair.name === undefined ? id : identity(pair.name, 'Pair name').trim();
    if (name.length > 120) throw new Error('A differential pair name must have at most 120 characters.');
    const gap = number(pair.gap, .1, 5, 'Differential copper gap');
    return { id, name, positiveNetId, negativeNetId, width: number(pair.width, .1, 10, 'Differential trace width'), gap, viaGap: pair.viaGap === undefined ? gap : number(pair.viaGap, .1, 5, 'Differential via gap') };
  });
  const lengthNets = new Set<string>();
  const lengthTargets = array(value.lengthTargets, 'Net length targets').map((entry) => {
    object(entry, ['netId', 'target', 'tolerance'], 'Net length target');
    const netId = identity(entry.netId, 'Length target net');
    if (lengthNets.has(netId)) throw new Error('A net can have only one saved length target.');
    lengthNets.add(netId);
    return { netId, ...target({ target: entry.target, tolerance: entry.tolerance }) };
  });
  const targeted = new Set<string>();
  const pairTargets = array(value.pairTargets, 'Pair tuning targets').map((entry) => {
    object(entry, ['pairId', 'length', 'skew'], 'Pair tuning target');
    const pairId = identity(entry.pairId, 'Target pair');
    if (!ids.has(pairId) || targeted.has(pairId) || entry.length === undefined && entry.skew === undefined) throw new Error('A pair tuning target needs a unique known pair and a length or skew target.');
    targeted.add(pairId);
    return { pairId, ...(entry.length !== undefined ? { length: target(entry.length) } : {}), ...(entry.skew !== undefined ? { skew: target(entry.skew, true) } : {}) };
  });
  return { pairs, lengthTargets, pairTargets };
}

/** Board-local references are checked without inventing or renaming logical nets. */
export function validatePcbRoutingReferences(rules: PcbRoutingRules, netIds: readonly string[]): void {
  const known = new Set(netIds);
  for (const pair of rules.pairs) if (!known.has(pair.positiveNetId) || !known.has(pair.negativeNetId)) throw new Error(`Differential pair ${pair.id} references a net outside this board.`);
  for (const target of rules.lengthTargets) if (!known.has(target.netId)) throw new Error(`Length target ${target.netId} references a net outside this board.`);
}
