import { canMirror, canTurn } from '../schematic';
import type { ModuleLookup, Project } from '../types';
import { defOf, partOf } from './shared';

/**
 * Another module for a part that stays where it is (brief 166): a resistor's value or package changed in place. The part
 * keeps its id, its connections, its place on the sheet, the board and in 3D — so every pin on a net and every mounting
 * point in use must exist in the new module, or nothing changes.
 */
export type PartSwapCommand = { type: 'part.swap'; id: string; moduleId: string };

export function swapPartModule(p: Project, cmd: PartSwapCommand, lookup: ModuleLookup): Record<string, unknown> {
  const part = partOf(p, cmd.id);
  const from = defOf(lookup, part.moduleId), to = defOf(lookup, cmd.moduleId);
  if (from.id === to.id) return { id: part.id, moduleId: to.id, unchanged: true };
  if (part.route) throw new Error(`${part.id} is a wire: change its kind with set_wire.`);
  if (from.board || to.board) throw new Error(`${from.board ? part.id : to.id} is a circuit board as its PCB makes it: it is not swapped. Change the board in the PCB place.`);
  if (from.category !== to.category) throw new Error(`${part.id} is a ${from.category} part and ${to.id} a ${to.category} one: a part keeps its kind when it is swapped. Add the other part and remove this one.`);
  if (from.programmable || to.programmable) throw new Error(`${part.id} is programmed (or ${to.id} would be): a controller keeps its module and its code. Add the other board and move the code.`);
  const pins = new Set((to.pins ?? []).map((pin) => pin.id));
  const lost = p.nets.flatMap((net) => net.nodes.filter((node) => node.partId === part.id && !pins.has(node.pinId)).map((node) => `${part.id}.${node.pinId} (${net.name})`));
  if (lost.length) throw new Error(`${to.id} has no pin for ${lost.join(', ')}: disconnect them first, or choose a part with those pins.`);
  const ports = new Set((to.ports ?? []).map((port) => port.id));
  const mated = p.mates.flatMap((mate) => [mate.a, mate.b]).filter((ref) => ref.partId === part.id && !ports.has(ref.portId)).map((ref) => ref.portId);
  const routed = p.parts.flatMap((wire) => (wire.route ?? []).filter((at) => at.partId === part.id && (at.pin && !pins.has(at.pin) || at.port && !ports.has(at.port))).map((at) => at.pin ?? at.port!));
  const missing = [...new Set([...mated, ...routed])];
  if (missing.length) throw new Error(`${to.id} has no mounting point or pin ${missing.join(', ')}, which ${part.id} is mated or wired by. Take those off first.`);
  if (part.name === from.name) part.name = to.name;
  part.moduleId = to.id;
  if (part.schematic) {
    const { rotation, mirror, noConnect, ...at } = part.schematic;
    const flags = noConnect?.filter((pin) => pins.has(pin));
    part.schematic = { ...at, ...(rotation && canTurn(to) ? { rotation } : {}), ...(mirror && canMirror(to) ? { mirror } : {}), ...(flags?.length ? { noConnect: flags } : {}) };
  }
  return { id: part.id, from: from.id, to: to.id, name: part.name };
}
