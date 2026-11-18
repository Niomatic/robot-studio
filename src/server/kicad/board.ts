import type { CircuitElement } from '@core/boardCircuit';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { Pcb, Project } from '@core/types';
import { loadEda, type EdaModules } from '../eda/sidecar';
import { nativePairDrcRules } from '../pns/rules';
import { configureNativeNetClasses, nativeNetClassRules, type NativeNetSettings } from './netClassRules';
import { nativeScopedRules } from './scopedRules';

interface NativeLayer { type?: string; thickness?: number; color?: string; material?: string; epsilonR?: number; lossTangent?: number }
type BoardEda = EdaModules & {
  KicadPcb: { parse(text: string): { setup: { stackup?: unknown }; getString(): string }[] };
  Stackup: new (options: { layers: NativeLayer[] }) => unknown;
  StackupLayer: new (name: string) => NativeLayer;
  CircuitJsonToKicadProConverter: new (circuit: CircuitElement[]) => { runUntilFinished(): void; getOutput(): { board: { last_opened_board?: string; design_settings: { rules: Record<string, unknown>; rule_severities?: Record<string, string> } }; net_settings: NativeNetSettings; schematic?: { last_opened_files?: string[] } }; getOutputString(): string };
};

/** Preserve the converter's copper/pin identity, adding the project's real physical stack. */
export async function configureNativeBoard(text: string, pcb: Pcb): Promise<string> {
  const eda = await loadEda() as BoardEda;
  const native = eda.KicadPcb.parse(text)[0];
  if (!native?.setup) throw new Error('The generated KiCad board has no setup section.');
  const { stackup } = pcbConfiguration(pcb), { stack } = stackup;
  const rows: NativeLayer[] = [];
  const add = (name: string, type: string, values: Omit<NativeLayer, 'type'> = {}) => {
    const row = new eda.StackupLayer(name);
    row.type = type; row.thickness = values.thickness; row.color = values.color; row.material = values.material; row.epsilonR = values.epsilonR; row.lossTangent = values.lossTangent;
    rows.push(row);
  };
  // KiCad matches a colour by its own name, as written ("Green", "White"): a name in lower case is none of them.
  const named = (color: string | null | undefined) => color ? color[0].toUpperCase() + color.slice(1) : undefined;
  const dielectric = (index: number, item: (typeof stack.dielectrics)[number], thickness = item.thickness) => add(`dielectric ${index + 1}`, item.kind, { thickness, material: item.material, epsilonR: item.epsilon, lossTangent: item.lossTangent });
  add('F.SilkS', 'Top Silk Screen', { color: named(stack.silkscreen.top) });
  add('F.Mask', 'Top Solder Mask', { thickness: stack.masks.top?.thickness, color: named(stack.masks.top?.color) });
  if (stack.copper.length === 1) {
    // A single-sided board is built by KiCad as two copper layers; the empty one is as thin as copper comes and plots nothing (brief 156).
    const empty = .0175, own = stack.copper[0], substrate = stack.dielectrics[0];
    add('F.Cu', 'copper', { thickness: own.layer === 'top' ? own.thickness : empty });
    dielectric(0, substrate, Math.max(.025, substrate.thickness - empty));
    add('B.Cu', 'copper', { thickness: own.layer === 'bottom' ? own.thickness : empty });
  } else stack.copper.forEach((layer, i) => {
    add(layer.layer === 'top' ? 'F.Cu' : layer.layer === 'bottom' ? 'B.Cu' : `In${layer.layer.slice(5)}.Cu`, 'copper', { thickness: layer.thickness });
    if (i < stack.copper.length - 1) dielectric(i, stack.dielectrics[i]);
  });
  add('B.Mask', 'Bottom Solder Mask', { thickness: stack.masks.bottom?.thickness, color: named(stack.masks.bottom?.color) });
  add('B.SilkS', 'Bottom Silk Screen', { color: named(stack.silkscreen.bottom) });
  native.setup.stackup = new eda.Stackup({ layers: rows });
  return native.getString();
}

/** KiCad DRC loads design minima from a same-basename project, not from Gerber settings. */
export async function nativeProject(circuit: CircuitElement[], pcb: Pcb, nets: Project['nets'] = []): Promise<string> {
  const eda = await loadEda() as BoardEda;
  const converter = new eda.CircuitJsonToKicadProConverter(circuit);
  converter.runUntilFinished();
  const project = converter.getOutput();
  const { rules, routing } = pcbConfiguration(pcb);
  const classes = pcb.netClasses?.classes ?? [];
  const clearanceFloor = Math.min(rules.clearance, ...classes.map((item) => item.clearance), ...(routing?.pairs ?? []).flatMap((pair) => [pair.gap, pair.viaGap]));
  // KiCad's absolute floor cannot be overridden by a scoped custom pair rule.
  for (const netClass of project.net_settings.classes) netClass.clearance = rules.clearance;
  configureNativeNetClasses(project.net_settings, pcb, nets, circuit);
  const padDrills = circuit.filter((element) => element.type === 'pcb_plated_hole').map((element) => Number(element.hole_diameter ?? element.hole_width)).filter((drill) => Number.isFinite(drill) && drill > 0);
  Object.assign(project.board.design_settings.rules, {
    min_clearance: clearanceFloor, min_copper_edge_clearance: rules.edgeClearance,
    min_track_width: Math.min(rules.signalWidth, rules.powerWidth, ...classes.map((item) => item.minWidth)), min_via_diameter: Math.min(rules.viaDiameter, ...classes.map((item) => item.viaDiameter ?? rules.viaDiameter)),
    min_through_hole_diameter: Math.min(rules.viaDrill, ...padDrills, ...classes.map((item) => item.viaDrill ?? rules.viaDrill)), min_via_annular_width: Math.min((rules.viaDiameter - rules.viaDrill) / 2, ...classes.map((item) => ((item.viaDiameter ?? rules.viaDiameter) - (item.viaDrill ?? rules.viaDrill)) / 2)),
  });
  project.board.design_settings.rule_severities = {
    ...project.board.design_settings.rule_severities,
    missing_courtyard: 'warning', footprint_type_mismatch: 'error', footprint_filters_mismatch: 'warning',
  };
  project.board.last_opened_board = 'robot.kicad_pcb';
  if (project.schematic) project.schematic.last_opened_files = ['robot.kicad_sch'];
  return `${JSON.stringify(project, null, 2)}\n`;
}

/** Via targets and sourced component-hole dimensions have different native constraints. */
export function nativeDrcRules(pcb: Pcb, nets: Project['nets'] = [], circuit: CircuitElement[] = []): string {
  const { rules } = pcbConfiguration(pcb);
  return `(version 1)\n(rule "Configured through-via drill" (condition "A.Type == 'Via'") (constraint hole_size (min ${rules.viaDrill}mm)))\n` + nativeNetClassRules(pcb, nets, circuit) + nativePairDrcRules({ pcb, nets }) + nativeScopedRules(pcb, nets);
}

/**
 * The layers a board house gets as Gerbers: the copper the board has, the solder mask and silkscreen of each side that
 * has them, paste for both sides and the outline. A single-sided board's empty side is not plotted (brief 156).
 */
export function nativePlotLayers(pcb: Pcb): string[] {
  const { copperLayers, stackup: { stack } } = pcbConfiguration(pcb);
  const copper = copperLayers.map((layer) => layer === 'top' ? 'F.Cu' : layer === 'bottom' ? 'B.Cu' : `In${layer.slice(5)}.Cu`);
  return [...copper, ...(stack.masks.top ? ['F.Mask'] : []), ...(stack.masks.bottom ? ['B.Mask'] : []), 'F.Paste', 'B.Paste', ...(stack.silkscreen.top ? ['F.SilkS'] : []), ...(stack.silkscreen.bottom ? ['B.SilkS'] : []), 'Edge.Cuts'];
}
