import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import type { PcbScopedRule } from '@core/pcbScopedRules';
import type { Pcb, Project, Vec2 } from '@core/types';
import { graphicUuid } from './boardGraphics';
import { expressionString, netCondition } from './netClassRules';

const layerName = (layer: PcbCopperLayer) => layer === 'top' ? 'F.Cu' : layer === 'bottom' ? 'B.Cu' : `In${layer.slice(5)}.Cu`;
const number = (value: number) => String(+value.toFixed(6));
/** The KiCad rule area an area rule is scoped by; its name is what the rule's condition asks for. */
export const ruleAreaName = (rule: PcbScopedRule) => `RS_RULE_${rule.id}`;
const enabled = (pcb: Pcb) => (pcb.scopedRules ?? []).filter((rule) => !rule.disabled);

/**
 * Scoped rules (brief 159) as KiCad custom rules. They come after the net classes' and pairs' in the file, so KiCad takes
 * them over those (later rules win); each says what it asks of the copper in its scope. A rule on some layers is one rule
 * per layer, as KiCad's `layer` clause names one. Nets are compared with their literal names, as the net classes' are.
 */
export function nativeScopedRules(pcb: Pcb, nets: Project['nets']): string {
  const classes = pcb.netClasses?.classes ?? [];
  return enabled(pcb).flatMap((rule) => {
    const scope = rule.scope;
    let condition: string | undefined, layers: (PcbCopperLayer | undefined)[] = [undefined];
    if (scope.kind === 'nets') {
      const members = scope.nets.map((id) => nets.find((net) => net.id === id)).filter((net) => !!net);
      if (!members.length) return [];
      condition = members.map((net) => netCondition(net, nets)).join(' || ');
    } else if (scope.kind === 'classes') {
      const name = (id: string) => classes.find((item) => item.id === id)?.name;
      const a = name(scope.a), b = name(scope.b);
      if (!a || !b) return [];
      condition = `A.hasNetclass(${expressionString(a)}) && B.hasNetclass(${expressionString(b)})`;
    } else if (scope.kind === 'layers') layers = scope.layers;
    else { condition = `A.intersectsArea(${expressionString(ruleAreaName(rule))})`; layers = scope.layers ?? [undefined]; }
    const constraints = [
      ...(rule.clearance !== undefined ? [`(constraint clearance (min ${number(rule.clearance)}mm))`] : []),
      ...(rule.trackWidth ? [`(constraint track_width${rule.trackWidth.min !== undefined ? ` (min ${number(rule.trackWidth.min)}mm)` : ''}${rule.trackWidth.max !== undefined ? ` (max ${number(rule.trackWidth.max)}mm)` : ''})`] : []),
    ].join(' ');
    return layers.map((layer) => `(rule ${JSON.stringify(`Scoped ${rule.id}${layer ? ` ${layerName(layer)}` : ''}: ${rule.name}`)}${layer ? ` (layer ${JSON.stringify(layerName(layer))})` : ''}${condition ? ` (condition ${JSON.stringify(condition)})` : ''} ${constraints})\n`);
  }).join('');
}

/** The area rules' areas as KiCad 10 writes a rule area (checked against one pcbnew saved): named, keeping nothing out. */
export function nativeRuleAreas(pcb: Pcb, origin: { x: number; y: number }): string[] {
  const all = pcbConfiguration(pcb).copperLayers;
  const xy = ([x, y]: Vec2) => `(xy ${number(origin.x + x)} ${number(origin.y + y)})`;
  return enabled(pcb).flatMap((rule) => rule.scope.kind !== 'area' ? [] : [
    `(zone (layers ${(rule.scope.layers ?? all).map((layer) => JSON.stringify(layerName(layer))).join(' ')}) (uuid ${JSON.stringify(graphicUuid(`rule-area:${rule.id}`))}) (name ${JSON.stringify(ruleAreaName(rule))}) (hatch edge 0.5) (connect_pads (clearance 0)) (min_thickness 0.25) (keepout (tracks allowed) (vias allowed) (pads allowed) (copperpour allowed) (footprints allowed)) (placement (enabled no) (sheetname "")) (fill (thermal_gap 0.5) (thermal_bridge_width 0.5) (island_removal_mode 0)) (polygon (pts ${rule.scope.polygon.map(xy).join(' ')})))`,
  ]);
}
