import { resolvedFootprint } from '@core/pcbFootprint';
import type { ModuleDef, ModuleLookup, PinRef, Project } from '@core/types';

/** The carrier's mating contacts, not the circuitry inside the purchased modules. */
export function carrierSchematic(project: Project, lookup: ModuleLookup): { project: Project; lookup: ModuleLookup; logicalPin(pin: PinRef): PinRef } {
  const definitions = new Map<string, ModuleDef>();
  const bindings = new Map<string, Map<string, string[]>>();
  const logical = new Map<string, string>();
  // Expansion to physical aliases changes symbol extents. Arrange this derived
  // manufacturing sheet afresh; the owner's logical drawing positions stay intact.
  const parts = project.parts.filter((part) => !!project.pcb.placements[part.id]).map((part) => ({ ...part, schematic: undefined }));
  for (const part of parts) {
    const def = lookup(part.moduleId);
    if (!def) throw new Error(`Cannot export carrier interface ${part.id}: its module is missing.`);
    const f = resolvedFootprint(def), padsByPin = new Map<string, string[]>();
    for (const pad of f.pads) {
      padsByPin.set(pad.pinId, [...(padsByPin.get(pad.pinId) ?? []), pad.number]);
      logical.set(`${part.id}.${pad.number}`, pad.pinId);
    }
    bindings.set(part.id, padsByPin);
    const standard = def.schematicSymbol && f.pads.length === def.pins?.length && f.pads.every((pad) => pad.number === pad.pinId) ? def.schematicSymbol : undefined;
    definitions.set(def.id, { ...def, schematicSymbol: standard, footprint: { width: f.width, height: f.height }, pins: f.pads.map((pad) => {
      const pin = def.pins!.find((pin) => pin.id === pad.pinId)!;
      // This symbol describes passive mating contacts; device ERC is the whole-system schematic.
      return { id: pad.number, name: `${pin.name} (${pin.id})`, kind: 'passive', side: pin.side, pos: pad.at };
    }) });
  }
  const nets = project.nets.map((net) => ({ ...net, nodes: net.nodes.flatMap((node) => (bindings.get(node.partId)?.get(node.pinId) ?? []).map((number) => ({ partId: node.partId, pinId: number }))) })).filter((net) => net.nodes.length);
  return { project: { ...project, parts, nets }, lookup: (id) => definitions.get(id) ?? lookup(id), logicalPin: (pin) => ({ ...pin, pinId: logical.get(`${pin.partId}.${pin.pinId}`) ?? pin.pinId }) };
}
