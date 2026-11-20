import { assemblyPath } from './assembly';
import { annotationPlaceName, type Annotation, type AnnotationTarget } from './annotations';
import { boardById, boardLayout, boardOfPart } from './boards';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleLookup, type PartInstance, type Project, type Workspace } from './types';
import { GROUP_INFO, groupOf } from './groups';
import { motionDuration } from './motion';
import { schematicSheetOfPart } from './schematicSheets';

/**
 * What a note is about, told in full to the agent that reads it (brief 209): the place it was written in and what that place is,
 * and the thing that was picked with its particulars — a part with what it is, where it sits, how it is made or bought, its
 * specifications and what it is wired to; a connection with its pins; a track with its net, layer and width; a line of code with
 * the lines round it — and one sentence that says it all, as the person would. Worked out when the note is sent, from the project
 * as it is then: an agent reads what is true, and is told when the thing is gone.
 */

const PLACE_WHAT: Record<Workspace, string> = {
  assembly: 'the robot\'s 3D design: its parts, sub-assemblies and joints',
  controls: 'the robot\'s 3D design: its parts, sub-assemblies and joints',
  motion: 'the robot\'s motions, played on its joints',
  schematic: 'the schematic: what is connected to what',
  pcb: 'the circuit board: footprints and copper',
  code: 'the code of the robot\'s controllers',
  ai: 'the robot\'s AI models: what each is and where it runs',
  mechanical: 'the design of custom parts',
  project: 'the project\'s files',
  build: 'what it takes to build the robot',
};

const MAX_SPECS = 12, MAX_PINS = 40, MAX_PARTS = 12, CODE_LINES = 3;
const round = (n: number): number => Math.round(n * 100) / 100;
const short = (value: unknown): unknown => (typeof value === 'string' && value.length > 120 ? `${value.slice(0, 117)}…` : value);

/** One part as the agent needs it. */
function partFacts(project: Project, part: PartInstance, lookup: ModuleLookup): Record<string, unknown> {
  const def = lookup(part.moduleId);
  const path = assemblyPath(project, part.assemblyId).map((assembly) => assembly.name);
  const group = groupOf(part, def);
  const nets = project.nets.filter((net) => net.nodes.some((node) => node.partId === part.id));
  const pins = def?.pins?.length ?? 0, wired = new Set(nets.flatMap((net) => net.nodes.filter((node) => node.partId === part.id).map((node) => node.pinId))).size;
  const page = schematicSheetOfPart(project, part.id), board = boardOfPart(project, part.id);
  const specs = Object.entries(def?.specs ?? {}).slice(0, MAX_SPECS);
  const made = def?.manufacturing;
  return {
    id: part.id,
    name: part.name,
    ...(def ? { module: { id: def.id, name: def.name, category: CATEGORY_LABEL[def.category] ?? def.category, ...(def.manufacturer ? { maker: def.manufacturer } : {}), ...(def.description ? { description: short(def.description) } : {}) } } : { module: { id: part.moduleId, missing: true } }),
    group: GROUP_INFO[group]?.label ?? group,
    where: ['Robot', ...path].join(' › '),
    position: part.position.map(round),
    rotation: part.rotation.map(round),
    ...(made ? { made: { process: PROCESS_LABEL[made.process] ?? made.process, ...(made.material ? { material: made.material } : {}) } } : { bought: true }),
    ...(specs.length ? { specs: Object.fromEntries(specs.map(([key, value]) => [key, short(value)])) } : {}),
    ...(pins ? { pins: { count: pins, wired, nets: nets.slice(0, MAX_PINS).map((net) => net.name) } } : {}),
    ...(board ? { board } : {}),
    ...(page ? { schematicPage: page.sheetId } : {}),
    ...(part.route?.length ? { wire: { from: tie(part.route[0]), to: tie(part.route[part.route.length - 1]), ...(part.length ? { length_mm: part.length } : {}) } } : {}),
  };
}

/** Where a wire is tied: a pin, a port or a point on a part. */
const tie = (point: { partId: string; pin?: string; port?: string }): string => `${point.partId}${point.pin ? `.${point.pin}` : point.port ? `.${point.port}` : ''}`;

const pinsOf = (project: Project, netId: string): string[] => project.nets.find((net) => net.id === netId)?.nodes.map((node) => `${node.partId}.${node.pinId}`) ?? [];

/** The particulars of what a note is about, from the project as it is now; `gone` when it is not there any more. */
function subject(project: Project, target: AnnotationTarget, lookup: ModuleLookup): Record<string, unknown> {
  const ids = target.ids ?? [];
  switch (target.kind) {
    case 'part': {
      const parts = ids.map((id) => project.parts.find((part) => part.id === id)).filter((part): part is PartInstance => !!part);
      if (!parts.length) return { gone: `${ids.join(', ')} is no longer in the project` };
      return { parts: parts.slice(0, MAX_PARTS).map((part) => partFacts(project, part, lookup)), ...(parts.length < ids.length ? { gone: ids.filter((id) => !parts.some((part) => part.id === id)) } : {}) };
    }
    case 'assembly': {
      const assembly = project.assemblies.find((item) => item.id === ids[0]);
      if (!assembly) return { gone: `the sub-assembly ${ids[0]} is no longer in the project` };
      const parts = project.parts.filter((part) => part.assemblyId === assembly.id);
      return { assembly: { id: assembly.id, name: assembly.name, where: ['Robot', ...assemblyPath(project, assembly.parentId).map((item) => item.name)].join(' › '), parts: parts.length, partIds: parts.slice(0, 40).map((part) => part.id), subAssemblies: project.assemblies.filter((item) => item.parentId === assembly.id).map((item) => item.name) } };
    }
    case 'net': {
      const net = project.nets.find((item) => item.id === ids[0]);
      if (!net) return { gone: `the connection ${target.label} is no longer in the project` };
      const pins = pinsOf(project, net.id);
      return { net: { id: net.id, name: net.name, pins: pins.slice(0, MAX_PINS), ...(pins.length > MAX_PINS ? { morePins: pins.length - MAX_PINS } : {}) } };
    }
    case 'copper': {
      const pcb = boardLayout(project, target.boardId);
      const items = ids.map((id) => {
        const trace = pcb.traces.find((item) => item.id === id);
        if (trace) {
          const length = trace.points.slice(1).reduce((sum, at, i) => sum + Math.hypot(at[0] - trace.points[i][0], at[1] - trace.points[i][1]), 0);
          return { id, kind: 'track', net: project.nets.find((net) => net.id === trace.netId)?.name ?? trace.netId, layer: trace.layer, width_mm: trace.width, length_mm: round(length), from: trace.points[0], to: trace.points.at(-1) };
        }
        const via = pcb.vias.find((item) => item.id === id);
        return via ? { id, kind: 'via', net: project.nets.find((net) => net.id === via.netId)?.name ?? via.netId, at: via.at, diameter_mm: via.diameter, drill_mm: via.drill } : { id, gone: true };
      });
      return { board: target.boardId ?? boardById(project).id, copper: items };
    }
    case 'sheet': {
      const board = target.boardId ? boardById(project, target.boardId) : undefined;
      const sheet = board?.sheets?.find((item) => item.id === target.sheetId);
      const parts = target.sheetId ? project.parts.filter((part) => schematicSheetOfPart(project, part.id)?.sheetId === target.sheetId && part.boardId === target.boardId) : [];
      return { page: { board: board?.name ?? target.boardId, boardId: target.boardId, ...(sheet ? { name: sheet.name, sheetId: sheet.id } : {}), parts: parts.slice(0, 40).map((part) => part.id) } };
    }
    case 'board': {
      const board = boardById(project, target.boardId), pcb = boardLayout(project, target.boardId);
      return { board: { id: board.id, name: board.name, size_mm: [pcb.width, pcb.height], copperLayers: pcb.stackup?.copperLayers ?? 2, placed: Object.keys(pcb.placements).length, tracks: pcb.traces.length, vias: pcb.vias.length } };
    }
    case 'code': {
      const file = project.firmware.find((item) => item.partId === target.partId && item.path === target.path);
      if (!file) return { gone: `${target.path} of ${target.partId} is no longer in the project` };
      const lines = file.content.split('\n'), at = Math.min(Math.max(1, target.line ?? 1), lines.length);
      const from = Math.max(1, at - CODE_LINES), to = Math.min(lines.length, at + CODE_LINES);
      return { code: { controller: target.partId, file: target.path, line: at, text: lines[at - 1], around: lines.slice(from - 1, to).map((text, i) => `${from + i}: ${text}`) } };
    }
    case 'motion': {
      const motion = project.motions.find((item) => item.id === ids[0]);
      if (!motion) return { gone: `the motion ${target.label} is no longer in the project` };
      return { motion: { id: motion.id, name: motion.name, seconds: motionDuration(motion), keyframes: motion.keyframes.length, repeats: motion.loop, joints: [...new Set(motion.keyframes.flatMap((key) => Object.keys(key.joints)))] } };
    }
    case 'file':
      return { file: target.path };
    default:
      return {};
  }
}

/** The sentence an agent reads first: where, what was picked, and that the note is about it. */
function sentence(project: Project, note: Annotation, lookup: ModuleLookup): string {
  const where = `In ${annotationPlaceName(note.place)} (${PLACE_WHAT[note.place] ?? note.place})`;
  const t = note.target;
  if (t.kind === 'part') {
    const parts = (t.ids ?? []).map((id) => project.parts.find((part) => part.id === id)).filter((part): part is PartInstance => !!part);
    if (parts.length === 1) {
      const part = parts[0], def = lookup(part.moduleId), path = assemblyPath(project, part.assemblyId).map((a) => a.name);
      const kind = def ? `${def.name}, ${def.manufacturing ? `made — ${PROCESS_LABEL[def.manufacturing.process] ?? def.manufacturing.process}` : 'bought'}, ${GROUP_INFO[groupOf(part, def)]?.label ?? ''} group` : part.moduleId;
      return `${where} the person picked ${part.id} "${part.name}" (${kind}) in ${['Robot', ...path].join(' › ')}, and wrote about it:`;
    }
    if (parts.length) return `${where} the person picked ${parts.length} parts — ${parts.map((part) => `${part.id} "${part.name}"`).slice(0, 6).join(', ')} — and wrote about them:`;
  }
  if (t.kind === 'place') return `${where} the person picked nothing in particular, and wrote about the place as a whole:`;
  return `${where} the person picked ${t.label}, and wrote about it:`;
}

/** Everything an agent is given about a note besides its text: the sentence, the place, and the particulars of its target. */
export function annotationContext(project: Project, note: Annotation, lookup: ModuleLookup): Record<string, unknown> {
  return {
    summary: sentence(project, note, lookup),
    place: { name: annotationPlaceName(note.place), what: PLACE_WHAT[note.place] ?? note.place },
    picked: { kind: note.target.kind, label: note.target.label, ...subject(project, note.target, lookup) },
  };
}
