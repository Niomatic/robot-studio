import { Matrix4 } from 'three';
import { partsIn, subtreeIds } from '../assembly';
import { outsideHolds } from '../constraints';
import { partWorldBounds, unionBounds } from '../geometry';
import { decomposePose, isFiniteVec3, poseMatrix, quatFromEulerDeg, roundVec } from '../math';
import { nextSchematicSlot } from '../schematic';
import { projectForSchematicSheet, schematicSheetOfPart } from '../schematicSheets';
import { CATEGORY_REF_PREFIX, type Assembly, type ModuleLookup, type PartInstance, type Project, type Vec3 } from '../types';
import { AUTO_NET, attachedParts, defOf, nextAutoNetName, nextPartId, nextSeqId, partOf, removeParts, uniqueNetName } from './shared';

/** Commands on the robot → sub-assembly → part hierarchy. */
export type AssemblyCommand =
  /** New sub-assembly; `partIds` are moved into it (grouping). */
  | { type: 'assembly.create'; name?: string; parentId?: string; partIds?: string[] }
  /** Rename, describe, or move under another sub-assembly (`parentId: null` = top level). */
  | { type: 'assembly.update'; id: string; name?: string; description?: string; parentId?: string | null }
  /** Put parts into a sub-assembly (`assemblyId: null` = directly under the robot). */
  | { type: 'assembly.assign'; partIds: string[]; assemblyId: string | null }
  /** Move the whole sub-assembly rigidly: rotate about `pivot` (default: its centre), then translate. */
  | { type: 'assembly.transform'; id: string; translate?: Vec3; rotate?: Vec3; pivot?: Vec3 }
  /** Deep copy: nested sub-assemblies, parts, firmware, and the mates and nets that lie entirely inside. */
  | { type: 'assembly.duplicate'; id: string; translate?: Vec3; name?: string }
  /** Dissolve (contents move up one level) or, with `deleteParts`, delete everything inside. */
  | { type: 'assembly.remove'; id: string; deleteParts?: boolean };

type Result = Record<string, unknown>;

export function assemblyOf(p: Project, id: string): Assembly {
  const a = p.assemblies.find((x) => x.id === id);
  if (!a) throw new Error(`Sub-assembly "${id}" does not exist. Sub-assemblies: ${p.assemblies.map((x) => `${x.id} (${x.name})`).join(', ') || 'none'}.`);
  return a;
}

const vec = (v: Vec3 | undefined, what: string): Vec3 => {
  if (v === undefined) return [0, 0, 0];
  if (!isFiniteVec3(v)) throw new Error(`${what} must be [x, y, z].`);
  return v;
};

function centreOf(parts: PartInstance[], lookup: ModuleLookup): Vec3 {
  const b = unionBounds(parts.flatMap((part) => {
    const def = lookup(part.moduleId);
    return def ? [partWorldBounds(def, part)] : [];
  }));
  return b ? [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2] : [0, 0, 0];
}

function create(p: Project, cmd: Extract<AssemblyCommand, { type: 'assembly.create' }>): Result {
  if (cmd.parentId !== undefined) assemblyOf(p, cmd.parentId);
  const members = (cmd.partIds ?? []).map((id) => partOf(p, id));
  const id = nextSeqId(p.assemblies, 'A');
  const name = cmd.name?.trim() || `Sub-assembly ${id.slice(1)}`;
  p.assemblies.push({ id, name, ...(cmd.parentId ? { parentId: cmd.parentId } : {}) });
  for (const part of members) part.assemblyId = id;
  return { id, name, parts: members.map((m) => m.id) };
}

function update(p: Project, cmd: Extract<AssemblyCommand, { type: 'assembly.update' }>): Result {
  const a = assemblyOf(p, cmd.id);
  if (cmd.name !== undefined) {
    if (!cmd.name.trim()) throw new Error('A sub-assembly needs a name.');
    a.name = cmd.name.trim();
  }
  if (cmd.description !== undefined) {
    if (cmd.description) a.description = cmd.description;
    else delete a.description;
  }
  if (cmd.parentId === null) delete a.parentId;
  else if (cmd.parentId !== undefined) {
    assemblyOf(p, cmd.parentId);
    if (subtreeIds(p, a.id).includes(cmd.parentId)) throw new Error(`${a.id} (${a.name}) cannot be moved into itself or into something inside it.`);
    a.parentId = cmd.parentId;
  }
  return { id: a.id, name: a.name, parentId: a.parentId ?? null };
}

function assign(p: Project, cmd: Extract<AssemblyCommand, { type: 'assembly.assign' }>): Result {
  if (!cmd.partIds.length) throw new Error('No part ids given.');
  if (cmd.assemblyId !== null) assemblyOf(p, cmd.assemblyId);
  for (const part of cmd.partIds.map((id) => partOf(p, id))) {
    if (cmd.assemblyId) part.assemblyId = cmd.assemblyId;
    else delete part.assemblyId;
  }
  return { assemblyId: cmd.assemblyId, parts: cmd.partIds };
}

function transform(p: Project, cmd: Extract<AssemblyCommand, { type: 'assembly.transform' }>, lookup: ModuleLookup): Result {
  const a = assemblyOf(p, cmd.id);
  const members = partsIn(p, a.id);
  if (!members.length) throw new Error(`${a.id} (${a.name}) has no parts to move.`);
  // Parts mated onto a member ride along even when they live elsewhere, as they do when a single part moves.
  const ids = new Set(members.flatMap((m) => [m.id, ...attachedParts(p, m.id)]));
  // Mates hold: a sub-assembly mounted on something outside it cannot be moved away from it.
  const [hold] = outsideHolds(p, ids);
  if (hold) {
    const how = hold.joint ? `Use move_joints on joint "${hold.joint.name}" (${hold.id}) to move it` : 'Move what it is mounted on';
    throw new Error(`${a.id} (${a.name}) is mounted on ${hold.a.partId} through ${hold.b.partId} (mate ${hold.id}), so it cannot be moved on its own. ${how}, or remove that mate first.`);
  }
  const [tx, ty, tz] = vec(cmd.translate, 'translate');
  const [px, py, pz] = cmd.pivot ? vec(cmd.pivot, 'pivot') : centreOf(members, lookup);
  const delta = new Matrix4()
    .makeTranslation(tx + px, ty + py, tz + pz)
    .multiply(new Matrix4().makeRotationFromQuaternion(quatFromEulerDeg(vec(cmd.rotate, 'rotate'))))
    .multiply(new Matrix4().makeTranslation(-px, -py, -pz));
  for (const id of ids) {
    const part = partOf(p, id);
    Object.assign(part, decomposePose(delta.clone().multiply(poseMatrix(part.position, part.rotation))));
  }
  return { id: a.id, moved: [...ids], pivot: roundVec([px, py, pz]) };
}

function duplicate(p: Project, cmd: Extract<AssemblyCommand, { type: 'assembly.duplicate' }>, lookup: ModuleLookup): Result {
  const root = assemblyOf(p, cmd.id);
  const sourceIds = subtreeIds(p, root.id); // parents come before their children
  const members = p.parts.filter((part) => part.assemblyId !== undefined && sourceIds.includes(part.assemblyId));
  const b = unionBounds(members.flatMap((part) => {
    const def = lookup(part.moduleId);
    return def ? [partWorldBounds(def, part)] : [];
  }));
  const shift: Vec3 = cmd.translate ? vec(cmd.translate, 'translate') : [b ? Math.ceil(b.max[0] - b.min[0]) + 20 : 50, 0, 0];
  // A wire belongs to no sub-assembly: it is copied with the one that holds the part it starts or ends on.
  const inside = new Set(members.map((m) => m.id));
  members.push(...p.parts.filter((w) => w.route?.length && (inside.has(w.route[0].partId) || inside.has(w.route[w.route.length - 1].partId))));

  const asm = new Map<string, string>();
  for (const sourceId of sourceIds) {
    const src = assemblyOf(p, sourceId);
    const id = nextSeqId(p.assemblies, 'A');
    asm.set(sourceId, id);
    const parentId = sourceId === root.id ? src.parentId : asm.get(src.parentId!);
    p.assemblies.push({
      id,
      name: sourceId === root.id ? cmd.name?.trim() || `${src.name} copy` : src.name,
      ...(parentId ? { parentId } : {}),
      ...(src.description ? { description: src.description } : {}),
    });
  }

  const parts = new Map<string, string>();
  for (const src of members) {
    const def = defOf(lookup, src.moduleId);
    const id = nextPartId(p, def.refPrefix ?? CATEGORY_REF_PREFIX[def.category]);
    parts.set(src.id, id);
    const sheet = schematicSheetOfPart(p, src.id);
    const copy: PartInstance = {
      ...structuredClone(src),
      id,
      ...(src.route ? {} : { assemblyId: asm.get(src.assemblyId!)! }),
      ...(sheet ? { boardId: sheet.boardId, schematicSheetId: sheet.sheetId } : {}),
      position: src.route ? src.position : roundVec([src.position[0] + shift[0], src.position[1] + shift[1], src.position[2] + shift[2]]),
    };
    // The copy is a different physical board: it keeps the board type but not the port.
    if (copy.build?.fqbn) copy.build = { fqbn: copy.build.fqbn };
    else delete copy.build;
    if (def.pins?.length) copy.schematic = { ...nextSchematicSlot(sheet ? projectForSchematicSheet(p, sheet.boardId, sheet.sheetId) : p, lookup, def), ...(copy.schematic?.rotation ? { rotation: copy.schematic.rotation } : {}) };
    p.parts.push(copy);
    for (const file of p.firmware.filter((f) => f.partId === src.id)) p.firmware.push({ ...file, partId: id });
  }

  // A copied wire runs through the copies of the parts it was tied to; a point on a part outside the group stays where it was.
  for (const id of parts.values()) {
    const copy = p.parts.find((x) => x.id === id)!;
    if (copy.route) copy.route = copy.route.map((point) => ({ ...point, partId: parts.get(point.partId) ?? point.partId }));
  }

  // Mates and nets that lie entirely inside the group are copied; links to the outside are not.
  for (const m of [...p.mates]) {
    const a = parts.get(m.a.partId);
    const bb = parts.get(m.b.partId);
    if (a && bb) p.mates.push({ ...m, id: nextSeqId(p.mates, 'MT'), a: { partId: a, portId: m.a.portId }, b: { partId: bb, portId: m.b.portId } });
  }
  for (const n of [...p.nets]) {
    if (!n.nodes.every((nd) => parts.has(nd.partId))) continue;
    const id = nextSeqId(p.nets, 'N');
    const net = { id, name: '', nodes: n.nodes.map((nd) => ({ partId: parts.get(nd.partId)!, pinId: nd.pinId })) };
    p.nets.push(net);
    net.name = AUTO_NET.test(n.name) ? nextAutoNetName(p, id) : uniqueNetName(p, n.name, id);
  }

  return { id: asm.get(root.id), assemblies: Object.fromEntries(asm), parts: Object.fromEntries(parts), translate: shift };
}

function remove(p: Project, cmd: Extract<AssemblyCommand, { type: 'assembly.remove' }>): Result {
  const a = assemblyOf(p, cmd.id);
  if (cmd.deleteParts) {
    const ids = subtreeIds(p, a.id);
    const partIds = partsIn(p, a.id).map((x) => x.id);
    removeParts(p, partIds);
    p.assemblies = p.assemblies.filter((x) => !ids.includes(x.id));
    return { removed: ids, removedParts: partIds };
  }
  // Dissolve: what was inside moves up one level.
  for (const child of p.assemblies) {
    if (child.parentId !== a.id) continue;
    if (a.parentId) child.parentId = a.parentId;
    else delete child.parentId;
  }
  for (const part of p.parts) {
    if (part.assemblyId !== a.id) continue;
    if (a.parentId) part.assemblyId = a.parentId;
    else delete part.assemblyId;
  }
  p.assemblies = p.assemblies.filter((x) => x.id !== a.id);
  return { removed: [a.id], contentsMovedTo: a.parentId ?? null };
}

export function applyAssemblyCommand(p: Project, cmd: AssemblyCommand, lookup: ModuleLookup): Result {
  switch (cmd.type) {
    case 'assembly.create':
      return create(p, cmd);
    case 'assembly.update':
      return update(p, cmd);
    case 'assembly.assign':
      return assign(p, cmd);
    case 'assembly.transform':
      return transform(p, cmd, lookup);
    case 'assembly.duplicate':
      return duplicate(p, cmd, lookup);
    case 'assembly.remove':
      return remove(p, cmd);
  }
}
