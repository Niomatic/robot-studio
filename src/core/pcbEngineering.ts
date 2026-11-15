import { isSupplyNet, pcbPads } from './pcb';
import { pcbConfiguration } from './pcbConfiguration';
import { normalizePcbEngineering, type PcbEngineeringSpec } from './pcbEngineeringSpec';
import type { ModuleLookup, Project, Vec2 } from './types';

export const PCB_ENGINEERING_SOURCES = [
  'https://docs.kicad.org/10.0/en/pcb_calculator/pcb_calculator.html',
  'https://raw.githubusercontent.com/KiCad/kicad-source-mirror/10.0/pcb_calculator/tracks_width_versus_current_formula.md',
  'https://raw.githubusercontent.com/KiCad/kicad-source-mirror/10.0/pcb_calculator/calculator_panels/panel_via_size.cpp',
];
const MIL = .0254, RHO = 1.72e-8;

/** IPC-2221 equation published by KiCad; area in mm², result in A. */
export function ipc2221Current(area: number, temperatureRise: number, internal = false): number {
  return (internal ? .024 : .048) * temperatureRise ** .44 * (area / MIL ** 2) ** .725;
}
export function ipc2221RequiredArea(current: number, temperatureRise: number, internal = false): number {
  return (current / ((internal ? .024 : .048) * temperatureRise ** .44)) ** (1 / .725) * MIL ** 2;
}

export interface PcbEngineeringCheck {
  kind: 'trace' | 'via' | 'pad'; id: string; netId?: string; layer?: string; at?: Vec2;
  status: 'pass' | 'fail' | 'unrated'; current: number | null;
  width?: number; effectiveWidth?: number; drill?: number; effectiveDrill?: number;
  area: number; requiredArea: number | null; capacity: number; length: number;
  resistance: number | null; voltageDrop: number | null; powerLoss: number | null;
  estimatedRise: number | null; estimatedCopperTemperature: number | null;
  requiredNominalWidth?: number; requiredNominalDrill?: number;
}
export interface PcbEngineeringIssue { code: string; severity: 'error' | 'warning'; message: string; kind?: PcbEngineeringCheck['kind']; id?: string; netId?: string }

/** Inspect an already board-scoped project; no inferred DC flow or parallel sharing. */
export function pcbEngineeringReport(project: Project, lookup: ModuleLookup, raw: PcbEngineeringSpec) {
  const spec = normalizePcbEngineering(raw), config = pcbConfiguration(project.pcb), pads = pcbPads(project, lookup);
  const currents = new Map(spec.currents.map((item) => [item.netId, item.current]));
  const checks: PcbEngineeringCheck[] = [], issues: PcbEngineeringIssue[] = [];
  const issue = (code: string, message: string, target: Partial<PcbEngineeringCheck> = {}, severity: PcbEngineeringIssue['severity'] = 'error') => issues.push({ code, severity, message, ...target.kind && { kind: target.kind }, ...target.id && { id: target.id }, ...target.netId && { netId: target.netId } });
  if (spec.minCopper > config.stackup.copperThickness) issue('copper-assumption', `Minimum copper ${spec.minCopper} mm exceeds configured nominal ${config.stackup.copperThickness} mm.`);
  for (const item of spec.currents) {
    if (!project.nets.some((net) => net.id === item.netId)) issue('missing-net', `Declared current refers to absent net ${item.netId}.`, item);
    else if (!pads.some((pad) => pad.netId === item.netId)) issue('no-carrier-pads', `Declared net ${item.netId} has no actual carrier pads to inspect.`, item);
    else if (pads.filter((pad) => pad.netId === item.netId).length > 1 && !project.pcb.traces.some((trace) => trace.netId === item.netId)) issue('missing-copper', `Declared net ${item.netId} has multiple carrier pads but no traces. Connectivity still needs DRC.`, item);
  }
  for (const net of project.nets) if (pads.some((pad) => pad.netId === net.id) && isSupplyNet(project, lookup, net) && !currents.has(net.id)) issue('missing-supply-current', `Carrier supply/ground net ${net.id} needs an explicit current budget.`, { netId: net.id });
  const add = (element: Pick<PcbEngineeringCheck, 'kind' | 'id' | 'netId' | 'layer' | 'at'>, area: number, length: number, internal = false, geometry: Partial<PcbEngineeringCheck> = {}) => {
    const current = element.netId !== undefined ? currents.get(element.netId) ?? null : null;
    const valid = Number.isFinite(area) && area > 0 && Number.isFinite(length) && length > 0;
    const capacity = valid ? ipc2221Current(area, spec.temperatureRise, internal) : 0;
    const requiredArea = current === null ? null : ipc2221RequiredArea(current, spec.temperatureRise, internal);
    const resistanceValue = valid ? RHO * length * 1000 / area : NaN;
    const resistance = Number.isFinite(resistanceValue) ? resistanceValue : null;
    const rise = current === null || !valid ? null : current === 0 ? 0 : (current / ((internal ? .024 : .048) * (area / MIL ** 2) ** .725)) ** (1 / .44);
    const estimatedRise = rise !== null && Number.isFinite(rise) ? rise : null;
    const check: PcbEngineeringCheck = { ...element, ...geometry, current, area: valid ? area : 0, requiredArea, capacity: Number.isFinite(capacity) ? capacity : 0, length: Number.isFinite(length) ? length : 0, resistance, voltageDrop: current === null || resistance === null ? null : current * resistance, powerLoss: current === null || resistance === null ? null : current ** 2 * resistance, estimatedRise, estimatedCopperTemperature: estimatedRise === null ? null : spec.ambient + estimatedRise, status: !valid || current !== null && capacity + 1e-9 < current ? 'fail' : current === null ? 'unrated' : 'pass' };
    checks.push(check);
    if (!valid) issue('invalid-geometry', `${element.kind} ${element.id} has invalid or tolerance-exhausted geometry.`, element);
    else if (current !== null && capacity + 1e-9 < current) issue('current-capacity', `${element.kind} ${element.id} on ${element.netId} screens at ${capacity.toFixed(3)} A, below declared ${current} A at ${spec.temperatureRise} °C rise.`, element);
    if (current !== null && (current > (internal ? 17.5 : 35) || element.kind === 'trace' && geometry.effectiveWidth! > 10.16)) { check.status = 'fail'; issue('formula-range', `${element.kind} ${element.id} exceeds KiCad's published IPC-2221 calculation range.`, element); }
  };
  for (const trace of project.pcb.traces) {
    const internal = trace.layer !== 'top' && trace.layer !== 'bottom', effectiveWidth = trace.width * (1 - spec.widthTolerance);
    const length = trace.points.reduce((sum, point, index) => index ? sum + Math.hypot(point[0] - trace.points[index - 1][0], point[1] - trace.points[index - 1][1]) : sum, 0);
    const current = currents.get(trace.netId);
    add({ kind: 'trace', id: trace.id, netId: trace.netId, layer: trace.layer }, effectiveWidth * spec.minCopper, length, internal, { width: trace.width, effectiveWidth, ...current !== undefined && { requiredNominalWidth: ipc2221RequiredArea(current, spec.temperatureRise, internal) / spec.minCopper / (1 - spec.widthTolerance) } });
  }
  const barrel = (kind: 'via' | 'pad', id: string, netId: string | undefined, drill: number, size: number, at: Vec2) => {
    const effectiveDrill = drill - spec.drillTolerance;
    // shortcut: KiCad's cylindrical-area estimate, not qualified via/PTH thermal analysis.
    const area = effectiveDrill > 0 ? Math.PI * (effectiveDrill + spec.minPlating) * spec.minPlating : 0;
    const current = netId !== undefined ? currents.get(netId) : undefined;
    add({ kind, id, netId, at }, area, config.stackup.thickness, false, { drill, effectiveDrill, ...current !== undefined && { requiredNominalDrill: Math.max(0, ipc2221RequiredArea(current, spec.temperatureRise) / (Math.PI * spec.minPlating) - spec.minPlating) + spec.drillTolerance } });
    if (!Number.isFinite(size) || size * (1 - spec.widthTolerance) <= drill + spec.drillTolerance) { checks[checks.length - 1].status = 'fail'; issue('annular-ring', `${kind} ${id} has no copper annulus after width/drill tolerances.`, { kind, id, netId }); }
  };
  for (const via of project.pcb.vias) barrel('via', via.id, via.netId, via.drill, via.diameter, via.at);
  // A surface-mount land has no barrel and no annular ring.
  for (const pad of pads) if (pad.drill > 0) barrel('pad', pad.key, pad.netId, pad.drill, Math.min(...pad.size), [pad.x, pad.y]);
  const unknownNets = [...new Set(checks.filter((check) => check.netId && check.current === null).map((check) => check.netId!))];
  if (unknownNets.length) issue('undeclared-currents', `No current budget for ${unknownNets.join(', ')}; those elements are unrated.`, {}, 'warning');
  return {
    ok: !issues.some((item) => item.severity === 'error'), hardwareValidated: false as const, spec, checks, issues,
    summary: { traces: project.pcb.traces.length, vias: project.pcb.vias.length, pads: pads.length, rated: checks.filter((check) => check.current !== null).length, unrated: checks.filter((check) => check.current === null).length, failed: checks.filter((check) => check.status === 'fail').length },
    assumptions: [
      'Every trace, via and PTH pad on a declared net carries the full declared rail current. No inferred branching or credit for parallel contacts/vias.',
      `Minimum finished copper ${spec.minCopper} mm; barrel plating ${spec.minPlating} mm; trace/land width loss ${spec.widthTolerance * 100}%; finished drill reduction ${spec.drillTolerance} mm.`,
      `Ambient ${spec.ambient} °C; permitted rise ${spec.temperatureRise} °C; target copper ${spec.ambient + spec.temperatureRise} °C. IPC-2221 is an empirical screening estimate.`,
      'External traces use K=0.048, internal traces K=0.024; current=K·rise^0.44·area(mil²)^0.725. Via/PTH barrels use the external coefficient and area π·(finishedDrill+plating)·plating, following KiCad 10.',
      `Resistance uses KiCad's reference copper resistivity ${RHO} Ω·m. Each trace length is its complete actual polyline; a barrel spans full board thickness.`,
    ],
    limitations: [
      'Calculation pass is not fabrication certification or physical hardware validation. Validate minimum copper/plating and tolerances with the fabricator.',
      'No DC load-flow, connector/contact resistance, module internals, transient/current sharing, hot-resistivity correction, coupled component heating or enclosure airflow model. Per-element voltage drops/losses must not be summed as a measured supply path.',
      'Barrel capacity is a cylindrical-area approximation, not a qualified via/PTH thermal rating. Copper necks inside lands and pad-to-trace transitions still require manufacturing review.',
      'KiCad publishes the equation range as up to 35 A external/17.5 A internal, 100 °C rise and 400 mil width. Calculated rises beyond 100 °C are out-of-range overload indicators, not physical temperature predictions.',
      'Connectivity, clearance, creepage, fuse coordination, regulator accuracy, RF, firmware and physical assembly remain separate checks. Undeclared nets have no ampacity approval.',
    ],
    physicalTestsRequired: [
      'Measure supply voltage including startup/ripple/transients at every controller under the complete input/load envelope; apply the sourced module limits and design acceptance notes.',
      `Measure conductor, connector and component temperatures in the assembled enclosure at ${spec.ambient} °C ambient and declared load; confirm rise≤${spec.temperatureRise} °C without exceeding any component rating.`,
      'Inspect polarity, fuse/cutoff installation, soldering and header engagement before energizing.',
    ],
    notes: spec.notes, sources: [...new Set([...PCB_ENGINEERING_SOURCES, ...spec.sources])],
  };
}

export type PcbEngineeringReport = ReturnType<typeof pcbEngineeringReport>;
