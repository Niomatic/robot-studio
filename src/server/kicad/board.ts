import type { CircuitElement } from '@core/boardCircuit';
import { pcbConfiguration, silkInkOn } from '@core/pcbConfiguration';
import type { Pcb, Project } from '@core/types';
import { loadEda, type EdaModules } from '../eda/sidecar';
import { nativePairDrcRules } from '../pns/rules';
import { configureNativeNetClasses, nativeNetClassRules, type NativeNetSettings } from './netClassRules';

interface NativeLayer { type?: string; thickness?: number; color?: string; material?: string }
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
  const { stackup, copperLayers } = pcbConfiguration(pcb);
  const rows: NativeLayer[] = [];
  const add = (name: string, type: string, thickness?: number, color?: string, material?: string) => {
    const row = new eda.StackupLayer(name);
    row.type = type; row.thickness = thickness; row.color = color; row.material = material;
    rows.push(row);
  };
  // KiCad matches a colour by its own name, as written ("Green", "White"): a name in lower case is none of them.
  const named = (color: string) => color[0].toUpperCase() + color.slice(1), mask = named(stackup.solderMaskColor), ink = named(silkInkOn(stackup.solderMaskColor));
  add('F.SilkS', 'Top Silk Screen', undefined, ink);
  add('F.Mask', 'Top Solder Mask', undefined, mask);
  const gap = (stackup.thickness - stackup.copperLayers * stackup.copperThickness) / (stackup.copperLayers - 1);
  copperLayers.forEach((layer, i) => {
    const name = layer === 'top' ? 'F.Cu' : layer === 'bottom' ? 'B.Cu' : `In${layer.slice(5)}.Cu`;
    add(name, 'copper', stackup.copperThickness);
    if (i < copperLayers.length - 1) add(`dielectric ${i + 1}`, 'core', gap, undefined, 'FR4');
  });
  add('B.Mask', 'Bottom Solder Mask', undefined, mask);
  add('B.SilkS', 'Bottom Silk Screen', undefined, ink);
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
  return `(version 1)\n(rule "Configured through-via drill" (condition "A.Type == 'Via'") (constraint hole_size (min ${rules.viaDrill}mm)))\n` + nativeNetClassRules(pcb, nets, circuit) + nativePairDrcRules({ pcb, nets });
}
