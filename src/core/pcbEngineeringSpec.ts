/** Dimensions are mm, currents A, temperatures °C; widthTolerance is fractional loss. */
export interface PcbEngineeringSpec {
  temperatureRise: number;
  ambient: number;
  minCopper: number;
  minPlating: number;
  widthTolerance: number;
  drillTolerance: number;
  currents: { netId: string; current: number }[];
  notes: string[];
  sources: string[];
}

function object(value: unknown, keys: string[], name: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) throw new Error(`PCB engineering ${name} must be an object with known fields.`);
}
function number(value: unknown, min: number, max: number, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`PCB engineering ${name} must be finite in [${min}, ${max}].`);
}
function list(value: unknown, limit: number, name: string): asserts value is unknown[] {
  if (!Array.isArray(value) || value.length > limit) throw new Error(`PCB engineering ${name} must be a list of at most ${limit} entries.`);
}
function text(value: unknown, limit: number, name: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || /[\x00-\x1f]/.test(value)) throw new Error(`PCB engineering ${name} must be nonempty bounded text.`);
}

/** Strict saved-file/MCP boundary. Values are assumptions, never an approval flag. */
export function normalizePcbEngineering(raw: unknown): PcbEngineeringSpec {
  object(raw, ['temperatureRise', 'ambient', 'minCopper', 'minPlating', 'widthTolerance', 'drillTolerance', 'currents', 'notes', 'sources'], 'specification');
  number(raw.temperatureRise, 1, 100, 'temperatureRise'); number(raw.ambient, -40, 125, 'ambient');
  number(raw.minCopper, .001, .2, 'minCopper'); number(raw.minPlating, .001, .2, 'minPlating');
  number(raw.widthTolerance, 0, .5, 'widthTolerance'); number(raw.drillTolerance, 0, .5, 'drillTolerance');
  list(raw.currents, 512, 'currents'); list(raw.notes, 64, 'notes'); list(raw.sources, 64, 'sources');
  const ids = new Set<string>();
  for (const item of raw.currents) {
    object(item, ['netId', 'current'], 'current'); text(item.netId, 128, 'netId');
    if (ids.has(item.netId)) throw new Error('PCB engineering current net IDs must be unique.');
    number(item.current, 0, 35, 'current'); ids.add(item.netId);
  }
  for (const note of raw.notes) text(note, 2048, 'note');
  for (const source of raw.sources) {
    text(source, 2048, 'source');
    try { const url = new URL(source); if (url.protocol !== 'https:' || url.username || url.password) throw new Error(); }
    catch { throw new Error('PCB engineering sources must use HTTPS without credentials.'); }
  }
  const spec = raw as unknown as PcbEngineeringSpec;
  return {
    temperatureRise: spec.temperatureRise, ambient: spec.ambient,
    minCopper: spec.minCopper, minPlating: spec.minPlating,
    widthTolerance: spec.widthTolerance, drillTolerance: spec.drillTolerance,
    currents: spec.currents.map((item) => ({ netId: item.netId, current: item.current })),
    notes: [...spec.notes], sources: [...spec.sources],
  };
}
