import { decomposePose, poseMatrix, roundVec } from '../math';
import { boardLayout, projectBoards, pruneBoardCopper } from '../boards';
import { prunePcbRoutingReferences } from '../pcbRoutingReferences';
import { prunePcbZoneReferences } from '../pcbZoneReferences';
import type { ModuleDef, ModuleLookup, Net, PartInstance, Project, Vec3 } from '../types';

/** Building blocks shared by the command handlers. They mutate the (already cloned) project they are given. */

export function partOf(p: Project, id: string): PartInstance {
  const part = p.parts.find((x) => x.id === id);
  if (!part) {
    const known = p.parts.map((x) => x.id).join(', ') || 'none';
    throw new Error(`Part "${id}" does not exist. Parts in the project: ${known}.`);
  }
  return part;
}

export function defOf(lookup: ModuleLookup, moduleId: string): ModuleDef {
  const def = lookup(moduleId);
  if (!def) throw new Error(`Module "${moduleId}" is not in the catalog. Use search_catalog to find valid module ids.`);
  return def;
}

export function findNet(p: Project, idOrName: string): Net {
  const net = p.nets.find((n) => n.id === idOrName) ?? p.nets.find((n) => n.name === idOrName);
  if (!net) throw new Error(`Net "${idOrName}" does not exist. Nets: ${p.nets.map((n) => n.name).join(', ') || 'none'}.`);
  return net;
}

/** Next free designator with this prefix: U1, U2 … */
export function nextSeqId(existing: { id: string }[], prefix: string): string {
  let n = 1;
  const taken = new Set(existing.map((x) => x.id));
  while (taken.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export const nextPartId = (p: Project, prefix: string): string => nextSeqId(p.parts, prefix);

/** Parts that ride along when `id` moves: everything mated onto it, transitively. */
export function attachedParts(p: Project, id: string): string[] {
  const out: string[] = [];
  const seen = new Set([id]);
  const queue = [id];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const m of p.mates) {
      if (m.a.partId === cur && !seen.has(m.b.partId)) {
        seen.add(m.b.partId);
        out.push(m.b.partId);
        queue.push(m.b.partId);
      }
    }
  }
  return out;
}

/** Puts a part at a new pose; with `carry`, everything mated onto it keeps its place relative to it. */
export function movePart(p: Project, part: PartInstance, position: Vec3, rotation: Vec3, carry: boolean): void {
  if (carry) {
    const delta = poseMatrix(position, rotation).multiply(poseMatrix(part.position, part.rotation).invert());
    for (const childId of attachedParts(p, part.id)) {
      const child = partOf(p, childId);
      const pose = decomposePose(delta.clone().multiply(poseMatrix(child.position, child.rotation)));
      child.position = pose.position;
      child.rotation = pose.rotation;
    }
  }
  part.position = roundVec(position);
  part.rotation = roundVec(rotation);
}

/** Names the studio gives a net nobody named: N$1, N$2 … */
export const AUTO_NET = /^N\$\d+$/;

export function nextAutoNetName(p: Project, selfId: string): string {
  let n = 1;
  while (p.nets.some((x) => x.id !== selfId && x.name === `N$${n}`)) n++;
  return `N$${n}`;
}

export function uniqueNetName(p: Project, wanted: string, selfId: string): string {
  const name = wanted.trim().replace(/\s+/g, '_');
  if (!name) throw new Error('Net name cannot be empty.');
  let candidate = name;
  let n = 2;
  while (p.nets.some((x) => x.id !== selfId && x.name === candidate)) candidate = `${name}_${n++}`;
  return candidate;
}

/** Drops nets that no longer join at least two pins, and the copper of nets that are gone. */
export function pruneNets(p: Project): void {
  p.nets = p.nets.filter((n) => n.nodes.length >= 2);
  const alive = new Set(p.nets.map((n) => n.id));
  for (const board of projectBoards(p)) {
    const pcb = boardLayout(p, board.id);
    pcb.traces = pcb.traces.filter((t) => alive.has(t.netId));
    pcb.vias = pcb.vias.filter((v) => alive.has(v.netId));
    pruneBoardCopper(p, pcb);
  }
  prunePcbRoutingReferences(p);
  prunePcbZoneReferences(p);
}

/** Removes parts together with everything that referred to them: wiring, mates, firmware, PCB placement. */
export function removeParts(p: Project, ids: string[]): void {
  const gone = new Set(ids);
  for (const board of projectBoards(p)) {
    const pcb = boardLayout(p, board.id);
    const affected = new Set(p.nets.filter((net) => net.nodes.some((node) => gone.has(node.partId) && pcb.placements[node.partId])).map((net) => net.id));
    pcb.traces = pcb.traces.filter((trace) => !affected.has(trace.netId));
    pcb.vias = pcb.vias.filter((via) => !affected.has(via.netId));
  }
  p.parts = p.parts.filter((x) => !gone.has(x.id));
  for (const n of p.nets) n.nodes = n.nodes.filter((nd) => !gone.has(nd.partId));
  p.mates = p.mates.filter((m) => !gone.has(m.a.partId) && !gone.has(m.b.partId));
  for (const m of p.mates) if (m.joint?.transmission && gone.has(m.joint.transmission)) delete m.joint.transmission;
  p.firmware = p.firmware.filter((f) => !gone.has(f.partId));
  for (const board of projectBoards(p)) for (const id of gone) {
    const pcb = boardLayout(p, board.id);
    delete pcb.placements[id];
    // Its pads' own mask and paste go with it (brief 159).
    if (pcb.padOverrides?.[id]) { delete pcb.padOverrides[id]; if (!Object.keys(pcb.padOverrides).length) delete pcb.padOverrides; }
  }
  pruneNets(p);
}
