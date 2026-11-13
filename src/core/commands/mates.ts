import { solveMate } from '../mate';
import type { ModuleLookup, PortRef, Project } from '../types';
import { attachedParts, defOf, movePart, nextSeqId, partOf } from './shared';

/** Commands on mates: one part attached to another, port to port. */
export type MateCommand =
  | { type: 'mate.create'; a: PortRef; b: PortRef; offset?: number; flip?: boolean; angle?: number }
  | { type: 'mate.remove'; id: string };

type Result = Record<string, unknown>;

function portDef(p: Project, lookup: ModuleLookup, ref: PortRef) {
  const part = partOf(p, ref.partId);
  const def = defOf(lookup, part.moduleId);
  const port = def.ports?.find((x) => x.id === ref.portId);
  if (!port) {
    const ports = def.ports?.map((x) => `${x.id} (${x.kind})`).join(', ') || 'none (this part has no mechanical ports)';
    throw new Error(`Port "${ref.partId}.${ref.portId}" does not exist. Ports of ${ref.partId}: ${ports}.`);
  }
  return { part, port };
}

function create(p: Project, cmd: Extract<MateCommand, { type: 'mate.create' }>, lookup: ModuleLookup): Result {
  if (cmd.a.partId === cmd.b.partId) throw new Error('A part cannot be mated to itself.');
  const a = portDef(p, lookup, cmd.a);
  const b = portDef(p, lookup, cmd.b);
  if (attachedParts(p, cmd.b.partId).includes(cmd.a.partId)) {
    throw new Error(`${cmd.a.partId} is already attached to ${cmd.b.partId}; mating ${cmd.b.partId} onto it would create a loop. Swap a and b, or remove the existing mate.`);
  }
  const offset = cmd.offset ?? 0;
  const flip = cmd.flip ?? false;
  const angle = cmd.angle ?? 0;
  if (![offset, angle].every(Number.isFinite)) throw new Error('offset and angle must be numbers.');
  const pose = solveMate(a.part, a.port, b.part, b.port, { offset, flip, angle });
  movePart(p, b.part, pose.position, pose.rotation, true);
  p.mates = p.mates.filter((m) => !(m.b.partId === cmd.b.partId && m.b.portId === cmd.b.portId));
  const id = nextSeqId(p.mates, 'MT');
  p.mates.push({ id, a: { ...cmd.a }, b: { ...cmd.b }, offset, flip, angle });
  const warnings: string[] = [];
  const [da, db] = [a.port.diameter, b.port.diameter];
  if (da !== undefined && db !== undefined && Math.abs(da - db) > 0.05) {
    const fit = [a.port.kind, b.port.kind].sort().join('+');
    if (fit === 'bore+shaft' || fit === 'hole+shaft') warnings.push(`Diameters differ: ${cmd.a.partId}.${cmd.a.portId} is Ø${da} mm, ${cmd.b.partId}.${cmd.b.portId} is Ø${db} mm.`);
  }
  return { id, moved: cmd.b.partId, position: b.part.position, rotation: b.part.rotation, alsoMoved: attachedParts(p, cmd.b.partId), warnings };
}

function remove(p: Project, cmd: Extract<MateCommand, { type: 'mate.remove' }>): Result {
  if (!p.mates.some((m) => m.id === cmd.id)) throw new Error(`Mate "${cmd.id}" does not exist. Mates: ${p.mates.map((m) => m.id).join(', ') || 'none'}.`);
  p.mates = p.mates.filter((m) => m.id !== cmd.id);
  return { removed: cmd.id };
}

export function applyMateCommand(p: Project, cmd: MateCommand, lookup: ModuleLookup): Result {
  return cmd.type === 'mate.create' ? create(p, cmd, lookup) : remove(p, cmd);
}
