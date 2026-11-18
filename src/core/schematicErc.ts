import type { ModuleLookup, PinRef, Project } from './types';

/**
 * KiCad's electrical rule check of the robot's schematic as the window and agents see it (brief 166, S2): every violation with
 * its rule in words and the pins and parts it names, so the sheet marks it where it is. Pure: the server runs KiCad.
 */

export interface ErcViolation {
  id: string;
  /** KiCad's rule code without its prefix: pin_not_connected, power_pin_not_driven, pin_to_pin … */
  rule: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  excluded: boolean;
  parts: string[];
  nets: string[];
  /** The pins KiCad names, in this project's own ids: where the sheet marks it. */
  pins: PinRef[];
}
export interface SchematicErcResult {
  projectId: string;
  /** What the schematic was when it was checked: a result whose key differs from the project's now is out of date. */
  key: string;
  ranAt: number; ms: number;
  engine: 'kicad'; version: string;
  violations: ErcViolation[];
}

/** KiCad's ERC rules in words, as a person looks for them; anything else keeps KiCad's own message. */
export const ERC_RULES: Record<string, { label: string; what: string }> = {
  pin_not_connected: { label: 'Pin not connected', what: 'A pin that is on no net and has no no-connect flag.' },
  pin_not_driven: { label: 'Input not driven', what: 'An input pin that nothing drives.' },
  power_pin_not_driven: { label: 'Power not driven', what: 'A power input that no power output or power flag feeds.' },
  pin_to_pin: { label: 'Pins in conflict', what: 'Two pins on one net whose kinds do not go together (two outputs, say).' },
  no_connect_connected: { label: 'No-connect connected', what: 'A pin flagged not connected that is on a net.' },
  no_connect_dangling: { label: 'No-connect alone', what: 'A no-connect flag on nothing.' },
  label_dangling: { label: 'Label alone', what: 'A label that joins nothing.' },
  global_label_dangling: { label: 'Label alone', what: 'A global label that joins nothing.' },
  single_global_label: { label: 'Single label', what: 'A net named on one page only, by one label.' },
  wire_dangling: { label: 'Wire alone', what: 'A wire whose end touches nothing.' },
  unconnected_wire_endpoint: { label: 'Wire end open', what: 'A wire that ends on nothing.' },
  endpoint_off_grid: { label: 'Off the grid', what: 'A pin or a wire end that is not on the connection grid.' },
  similar_labels: { label: 'Similar names', what: 'Two net names that differ only in their case.' },
  multiple_net_names: { label: 'Two names', what: 'A net that carries two names.' },
  duplicate_reference: { label: 'Repeated designator', what: 'Two symbols with one designator.' },
  missing_power_pin: { label: 'Power pin missing', what: 'A part whose power pins are not on the sheet.' },
  four_way_junction: { label: 'Four-way junction', what: 'Four wires meet at one dot.' },
  footprint_link_issues: { label: 'Footprint not found', what: 'A symbol whose footprint is not in the libraries.' },
  lib_symbol_issues: { label: 'Symbol library', what: 'A symbol whose library is missing or differs.' },
  lib_symbol_mismatch: { label: 'Symbol changed', what: 'A symbol differs from its library.' },
  conflicting_netclasses: { label: 'Net classes conflict', what: 'One net given two net classes.' },
  undefined_netclass: { label: 'Net class unknown', what: 'A net class named that the project does not define.' },
  missing_input_pin: { label: 'Input pin missing', what: 'A part whose input pins are not on the sheet.' },
  missing_bidi_pin: { label: 'Bidirectional pin missing', what: 'A part whose bidirectional pins are not on the sheet.' },
  label_multiple_wires: { label: 'Label on several wires', what: 'One label that touches more than one wire.' },
  same_local_global_label: { label: 'Local and global alike', what: 'A local label with the name of a global one.' },
  similar_power: { label: 'Similar supplies', what: 'Two supply names that differ only in their case.' },
  similar_label_and_power: { label: 'Label like a supply', what: 'A label with the name of a supply, in another case.' },
  hier_label_mismatch: { label: 'Sheet pins differ', what: 'A sheet\'s pins and its page\'s labels do not match.' },
  duplicate_sheet_names: { label: 'Repeated page names', what: 'Two pages of one level with one name.' },
  bus_definition_conflict: { label: 'Bus defined twice', what: 'A bus alias defined in two ways.' },
  bus_entry_needed: { label: 'Bus entry needed', what: 'A wire that meets a bus without an entry.' },
  bus_to_bus_conflict: { label: 'Buses in conflict', what: 'Two buses joined that share no member.' },
  bus_to_net_conflict: { label: 'Bus on a net', what: 'A bus joined to a wire that is not one of its members.' },
  net_not_bus_member: { label: 'Not a bus member', what: 'A net that meets a bus and is not among its members.' },
  unannotated: { label: 'No designator', what: 'A symbol without a reference designator.' },
  extra_units: { label: 'Extra units', what: 'A symbol with more units than its part has.' },
  missing_unit: { label: 'Unit missing', what: 'A part some of whose units are not placed.' },
  different_unit_footprint: { label: 'Units differ in footprint', what: 'Units of one part that name different footprints.' },
  different_unit_net: { label: 'Units differ in a net', what: 'Units of one part whose shared pin is on different nets.' },
  unit_value_mismatch: { label: 'Units differ in value', what: 'Units of one part with different values.' },
  footprint_filter: { label: 'Footprint filter', what: 'A footprint the symbol\'s filters do not allow.' },
  simulation_model_issue: { label: 'Simulation model', what: 'A symbol whose simulation model is wrong.' },
  unresolved_variable: { label: 'Unresolved text', what: 'A text variable that has no value.' },
};

export const ercRule = (rule: string) => ERC_RULES[rule] ?? { label: rule.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), what: '' };

const fnv = (text: string) => { let hash = 0x811c9dc5; for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193); } return (hash >>> 0).toString(16).padStart(8, '0'); };

/** What a check is of: the electrical parts, how they stand on their pages, the nets, and how the nets are drawn. */
export function ercSourceKey(project: Project, lookup: ModuleLookup): string {
  const parts = project.parts.filter((part) => lookup(part.moduleId)?.pins?.length).map((part) => [part.id, part.moduleId, part.boardId ?? null, part.schematicSheetId ?? null, part.schematic ?? null]);
  const source = JSON.stringify([parts, project.nets, project.schematicWires ?? null, project.schematicLabels ?? null, project.ercSettings ?? null, (project.boards ?? []).map((board) => [board.id, (board.sheets ?? []).map((sheet) => sheet.id)])]);
  return `${source.length.toString(16)}-${fnv(source)}`;
}

/** Errors first, then warnings, each rule's violations together. */
export function ercGroups(violations: ErcViolation[]): { rule: string; severity: ErcViolation['severity']; violations: ErcViolation[] }[] {
  const groups = new Map<string, ErcViolation[]>();
  for (const violation of violations) groups.set(violation.rule, [...groups.get(violation.rule) ?? [], violation]);
  const rank = { error: 0, warning: 1, info: 2 } as const;
  return [...groups].map(([rule, list]) => ({ rule, severity: list.reduce<ErcViolation['severity']>((worst, item) => rank[item.severity] < rank[worst] ? item.severity : worst, 'info'), violations: list }))
    .sort((a, b) => rank[a.severity] - rank[b.severity] || b.violations.length - a.violations.length || a.rule.localeCompare(b.rule));
}
