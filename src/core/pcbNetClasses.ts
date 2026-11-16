export interface PcbNetClass {
  id: string; name: string;
  trackWidth: number; minWidth: number; maxWidth: number; clearance: number;
  viaDrill?: number; viaDiameter?: number;
}
export interface PcbNetClasses {
  classes: PcbNetClass[];
  assignments: { netId: string; classId: string }[];
}

function object(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) throw new Error(`${label} has unsupported fields or is not an object.`);
}
function text(value: unknown, label: string, limit: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || /[\x00-\x1f]/.test(value)) throw new Error(`${label} must be nonempty text of at most ${limit} characters.`);
  return value;
}
function list(value: unknown, limit: number, label: string): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > limit) throw new Error(`${label} must be a list of at most ${limit} entries.`);
  return value;
}
function dimension(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label} must be between ${min} and ${max} mm.`);
  return value;
}

/** Explicit board-local membership; names never infer which nets belong to a class. */
export function normalizePcbNetClasses(value: unknown): PcbNetClasses {
  object(value, ['classes', 'assignments'], 'PCB net classes');
  const ids = new Set<string>(), names = new Set<string>();
  const classes = list(value.classes, 128, 'PCB net classes').map((raw): PcbNetClass => {
    object(raw, ['id', 'name', 'trackWidth', 'minWidth', 'maxWidth', 'clearance', 'viaDrill', 'viaDiameter'], 'PCB net class');
    const id = text(raw.id, 'Net class ID', 64), name = text(raw.name, 'Net class name', 120).trim(), folded = name.toLocaleUpperCase('en-US');
    if (!/^[A-Za-z][A-Za-z0-9_.-]*$/.test(id) || ids.has(id)) throw new Error('Net class IDs must be unique and contain letters, digits, dots, dashes or underscores, starting with a letter.');
    if (folded === 'DEFAULT' || names.has(folded)) throw new Error('Net class names must be unique without case sensitivity; Default is reserved for board defaults.');
    ids.add(id); names.add(folded);
    const minWidth = dimension(raw.minWidth, .1, 10, 'Class minimum width'), maxWidth = dimension(raw.maxWidth, minWidth, 10, 'Class maximum width');
    const trackWidth = dimension(raw.trackWidth, minWidth, maxWidth, 'Class preferred width'), clearance = dimension(raw.clearance, .1, 5, 'Class copper clearance');
    if ((raw.viaDrill === undefined) !== (raw.viaDiameter === undefined)) throw new Error('A net class must specify both via drill and diameter, or inherit both.');
    const viaDrill = raw.viaDrill === undefined ? undefined : dimension(raw.viaDrill, .2, 3, 'Class via drill');
    const viaDiameter = raw.viaDiameter === undefined ? undefined : dimension(raw.viaDiameter, .4, 5, 'Class via diameter');
    if (viaDiameter !== undefined && viaDiameter - viaDrill! < .2 - 1e-9) throw new Error('Class via diameter must be at least 0.2 mm larger than its drill.');
    return { id, name, trackWidth, minWidth, maxWidth, clearance, ...(viaDrill !== undefined ? { viaDrill, viaDiameter } : {}) };
  });
  const assigned = new Set<string>();
  const assignments = list(value.assignments, 4096, 'Net class assignments').map((raw) => {
    object(raw, ['netId', 'classId'], 'Net class assignment');
    const netId = text(raw.netId, 'Assigned net ID', 256), classId = text(raw.classId, 'Assigned class ID', 64);
    if (!ids.has(classId)) throw new Error(`Net ${netId} refers to unknown class ${classId}.`);
    if (assigned.has(netId)) throw new Error('A net can belong to only one net class on each board.');
    assigned.add(netId); return { netId, classId };
  });
  return { classes, assignments };
}

export function validatePcbNetClassReferences(config: PcbNetClasses, netIds: readonly string[]): void {
  const known = new Set(netIds);
  for (const assignment of config.assignments) if (!known.has(assignment.netId)) throw new Error(`Net class assignment ${assignment.netId} refers to a net outside this board.`);
}
