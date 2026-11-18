/**
 * How strict KiCad's electrical rule check is (brief 166, S3): which rule is an error, a warning or ignored, and which kinds of
 * pin may share a net — KiCad's "violation severity" and "pin conflicts map", kept with the project and written into the
 * KiCad project the check runs on. Only what differs from KiCad's defaults is stored.
 */

export const ERC_SEVERITIES = ['error', 'warning', 'ignore'] as const;
export type ErcSeverity = (typeof ERC_SEVERITIES)[number];

/** KiCad 10's own severities, as its templates write them. pin_to_pin is not among them: the pin map decides it. */
export const ERC_DEFAULT_SEVERITIES: Record<string, ErcSeverity> = {
  pin_not_connected: 'error', pin_not_driven: 'error', power_pin_not_driven: 'error', missing_power_pin: 'error',
  missing_input_pin: 'warning', missing_bidi_pin: 'warning', no_connect_connected: 'warning', no_connect_dangling: 'warning',
  wire_dangling: 'error', unconnected_wire_endpoint: 'warning', endpoint_off_grid: 'warning', four_way_junction: 'ignore',
  label_dangling: 'error', global_label_dangling: 'warning', single_global_label: 'ignore', label_multiple_wires: 'warning',
  same_local_global_label: 'warning', similar_labels: 'warning', similar_power: 'warning', similar_label_and_power: 'warning',
  multiple_net_names: 'warning', hier_label_mismatch: 'error', duplicate_sheet_names: 'error',
  bus_definition_conflict: 'error', bus_entry_needed: 'error', bus_to_bus_conflict: 'error', bus_to_net_conflict: 'error', net_not_bus_member: 'warning',
  conflicting_netclasses: 'error', undefined_netclass: 'error',
  duplicate_reference: 'error', unannotated: 'error', extra_units: 'error', missing_unit: 'warning', different_unit_footprint: 'error',
  different_unit_net: 'error', unit_value_mismatch: 'error',
  footprint_link_issues: 'warning', footprint_filter: 'ignore', lib_symbol_issues: 'warning', lib_symbol_mismatch: 'warning',
  simulation_model_issue: 'ignore', unresolved_variable: 'error',
};

/** The kinds of pin KiCad's map knows, in its order (rows and columns of the map). */
export const ERC_PIN_KINDS = ['input', 'output', 'bidirectional', 'tri_state', 'passive', 'free', 'unspecified', 'power_in', 'power_out', 'open_collector', 'open_emitter', 'no_connect'] as const;
export type ErcPinKind = (typeof ERC_PIN_KINDS)[number];
export const ERC_PIN_KIND_WORDS: Record<ErcPinKind, { label: string; short: string }> = {
  input: { label: 'Input', short: 'In' }, output: { label: 'Output', short: 'Out' }, bidirectional: { label: 'Bidirectional', short: 'Bi' },
  tri_state: { label: 'Tri-state', short: '3S' }, passive: { label: 'Passive', short: 'Pas' }, free: { label: 'Not internally connected', short: 'NIC' },
  unspecified: { label: 'Unspecified', short: 'Uns' }, power_in: { label: 'Power input', short: 'PwI' }, power_out: { label: 'Power output', short: 'PwO' },
  open_collector: { label: 'Open collector', short: 'OC' }, open_emitter: { label: 'Open emitter', short: 'OE' }, no_connect: { label: 'Not connected', short: 'NC' },
};

/** 0 the two kinds go together, 1 a warning, 2 an error. */
export type ErcLevel = 0 | 1 | 2;
export const ERC_LEVEL_WORDS: Record<ErcLevel, string> = { 0: 'Fine', 1: 'Warning', 2: 'Error' };

/** KiCad's default pin conflicts map (every template and demo of KiCad 10 writes this one). Symmetric. */
export const DEFAULT_PIN_MAP: ErcLevel[][] = [
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2],
  [0, 2, 0, 1, 0, 0, 1, 0, 2, 2, 2, 2],
  [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 2],
  [0, 1, 0, 0, 0, 0, 1, 1, 2, 1, 1, 2],
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2],
  [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 2],
  [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 2],
  [0, 2, 1, 2, 0, 0, 1, 0, 2, 2, 2, 2],
  [0, 2, 0, 1, 0, 0, 1, 0, 2, 0, 0, 2],
  [0, 2, 1, 1, 0, 0, 1, 0, 2, 0, 0, 2],
  [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
];

export interface SchematicErcSettings {
  /** Rules whose severity differs from KiCad's default. */
  severities?: Record<string, ErcSeverity>;
  /** The whole pin map, when it differs from KiCad's. */
  pinMap?: ErcLevel[][];
}

const N = ERC_PIN_KINDS.length;
const same = (a: ErcLevel[][], b: ErcLevel[][]) => a.every((row, i) => row.every((level, j) => level === b[i][j]));

/** A pin map given by somebody, checked: 12 × 12 of 0, 1 or 2, the same both ways round (a pair of kinds has one answer). */
export function checkPinMap(value: unknown): ErcLevel[][] {
  if (!Array.isArray(value) || value.length !== N || value.some((row) => !Array.isArray(row) || row.length !== N || row.some((level) => level !== 0 && level !== 1 && level !== 2))) {
    throw new Error(`A pin map is ${N} rows of ${N} levels — 0 fine, 1 warning, 2 error — in the order ${ERC_PIN_KINDS.join(', ')}.`);
  }
  const map = value as ErcLevel[][];
  for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) {
    if (map[i][j] !== map[j][i]) throw new Error(`A pin map says one thing for ${ERC_PIN_KINDS[i]} with ${ERC_PIN_KINDS[j]}, and another the other way round: give both cells the same level.`);
  }
  return map.map((row) => [...row]);
}

export function checkSeverity(rule: string, value: unknown): ErcSeverity {
  if (!Object.hasOwn(ERC_DEFAULT_SEVERITIES, rule)) throw new Error(`There is no rule ${rule} to set. Rules: ${Object.keys(ERC_DEFAULT_SEVERITIES).join(', ')}.`);
  if (!ERC_SEVERITIES.includes(value as ErcSeverity)) throw new Error(`A rule is an ${ERC_SEVERITIES.join(', ')}.`);
  return value as ErcSeverity;
}

/** What a project file holds, checked; what equals KiCad's defaults is dropped, and nothing left is none. */
export function normalizeErcSettings(value: unknown): SchematicErcSettings | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('The rule check settings are an object of severities and pinMap.');
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).some((key) => key !== 'severities' && key !== 'pinMap')) throw new Error('The rule check settings hold only severities and pinMap.');
  const out: SchematicErcSettings = {};
  if (raw.severities !== undefined) {
    if (!raw.severities || typeof raw.severities !== 'object' || Array.isArray(raw.severities)) throw new Error('severities is an object of rule → error, warning or ignore.');
    const severities: Record<string, ErcSeverity> = {};
    for (const [rule, level] of Object.entries(raw.severities)) {
      const severity = checkSeverity(rule, level);
      if (severity !== ERC_DEFAULT_SEVERITIES[rule]) severities[rule] = severity;
    }
    if (Object.keys(severities).length) out.severities = Object.fromEntries(Object.entries(severities).sort(([a], [b]) => a.localeCompare(b)));
  }
  if (raw.pinMap !== undefined) {
    const map = checkPinMap(raw.pinMap);
    if (!same(map, DEFAULT_PIN_MAP)) out.pinMap = map;
  }
  return out.severities || out.pinMap ? out : undefined;
}

/** Every rule's severity in effect. */
export const ercSeverities = (settings: SchematicErcSettings | undefined): Record<string, ErcSeverity> => ({ ...ERC_DEFAULT_SEVERITIES, ...settings?.severities });

/** The pin map in effect. */
export const ercPinMap = (settings: SchematicErcSettings | undefined): ErcLevel[][] => (settings?.pinMap ?? DEFAULT_PIN_MAP).map((row) => [...row]);

/** What the KiCad project's "erc" section says of them: only what differs, so KiCad keeps its own defaults for the rest. */
export function kicadErcSection(settings: SchematicErcSettings | undefined): { rule_severities?: Record<string, ErcSeverity>; pin_map?: ErcLevel[][] } {
  return { ...(settings?.severities ? { rule_severities: { ...settings.severities } } : {}), ...(settings?.pinMap ? { pin_map: ercPinMap(settings) } : {}) };
}
