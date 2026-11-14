import type { CircuitElement } from '@core/boardCircuit';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { Pcb } from '@core/types';
import { loadEda, type EdaModules } from '../eda/sidecar';

interface NativeLayer { type?: string; thickness?: number; color?: string; material?: string }
type BoardEda = EdaModules & {
  KicadPcb: { parse(text: string): { setup: { stackup?: unknown }; getString(): string }[] };
  Stackup: new (options: { layers: NativeLayer[] }) => unknown;
  StackupLayer: new (name: string) => NativeLayer;
  CircuitJsonToKicadProConverter: new (circuit: CircuitElement[]) => { runUntilFinished(): void; getOutput(): { board: { last_opened_board?: string; design_settings: { rules: Record<string, unknown>; rule_severities?: Record<string, string> } }; schematic?: { last_opened_files?: string[] } }; getOutputString(): string };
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
  add('F.SilkS', 'Top Silk Screen');
  add('F.Mask', 'Top Solder Mask', undefined, stackup.solderMaskColor);
  const gap = (stackup.thickness - stackup.copperLayers * stackup.copperThickness) / (stackup.copperLayers - 1);
  copperLayers.forEach((layer, i) => {
    const name = layer === 'top' ? 'F.Cu' : layer === 'bottom' ? 'B.Cu' : `In${layer.slice(5)}.Cu`;
    add(name, 'copper', stackup.copperThickness);
    if (i < copperLayers.length - 1) add(`dielectric ${i + 1}`, 'core', gap, undefined, 'FR4');
  });
  add('B.Mask', 'Bottom Solder Mask', undefined, stackup.solderMaskColor);
  add('B.SilkS', 'Bottom Silk Screen');
  native.setup.stackup = new eda.Stackup({ layers: rows });
  return native.getString();
}

/** KiCad DRC loads design minima from a same-basename project, not from Gerber settings. */
export async function nativeProject(circuit: CircuitElement[], pcb: Pcb): Promise<string> {
  const eda = await loadEda() as BoardEda;
  const converter = new eda.CircuitJsonToKicadProConverter(circuit);
  converter.runUntilFinished();
  const project = converter.getOutput();
  const { rules } = pcbConfiguration(pcb);
  const padDrills = circuit.filter((element) => element.type === 'pcb_plated_hole').map((element) => Number(element.hole_diameter ?? element.hole_width)).filter((drill) => Number.isFinite(drill) && drill > 0);
  Object.assign(project.board.design_settings.rules, {
    min_clearance: rules.clearance, min_copper_edge_clearance: rules.edgeClearance,
    min_track_width: Math.min(rules.signalWidth, rules.powerWidth), min_via_diameter: rules.viaDiameter,
    min_through_hole_diameter: Math.min(rules.viaDrill, ...padDrills), min_via_annular_width: (rules.viaDiameter - rules.viaDrill) / 2,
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
export function nativeDrcRules(pcb: Pcb): string {
  const { rules } = pcbConfiguration(pcb);
  return `(version 1)\n(rule "Configured through-via drill" (condition "A.Type == 'Via'") (constraint hole_size (min ${rules.viaDrill})))\n`;
}
