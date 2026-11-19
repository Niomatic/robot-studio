import { assemblyPath, childAssemblies } from '../assembly';
import { PART_GROUPS, groupOf } from '../groups';
import type { Assembly, ModuleLookup, PartGroup, PartInstance, Project } from '../types';

/**
 * Putting the robot together (brief 174). Two things, both shown: the order the design itself gives — every
 * sub-assembly built before the one it goes into, each with the kit of parts it takes — and the steps its
 * designer wrote (Project.assemblySteps), each with the parts fitted in it.
 */

/** One kind of part in a kit: how many, which, made here or bought. */
export interface KitLine {
  moduleId: string;
  name: string;
  quantity: number;
  refs: string[];
  made: boolean;
  group: PartGroup;
  fastener: boolean;
}

/** A sub-assembly to build — or several that are built alike — with what goes into one of them. */
export interface AssemblyStage {
  /** The sub-assembly's id; "robot" for the last stage, where everything is joined. */
  id: string;
  title: string;
  /** Where it sits: "Hexapod H1 › Leg 1". */
  path: string;
  /** The names of the sub-assemblies this stage builds, when several are alike; one name otherwise. */
  copies: string[];
  /** How many of it the robot has in all: its copies, in each of the alike sub-assemblies it sits in. */
  count: number;
  /** The parts of one of them, fasteners last. */
  kit: KitLine[];
  /** The sub-assemblies built earlier that go into it. */
  takes: string[];
  /** Joints inside one of them. */
  joints: number;
  /** Pieces in one of them, fasteners included. */
  pieces: number;
}

/** A step its designer wrote, with the parts it names resolved. */
export interface WrittenStep {
  id: string;
  title: string;
  text?: string;
  /** The sub-assembly it works on, by name and id. */
  assembly?: string;
  assemblyId?: string;
  /** The parts it fits, by designator, as its designer listed them. */
  parts: string[];
  kit: KitLine[];
  tools: string[];
}

export interface AssemblyPlan {
  stages: AssemblyStage[];
  steps: WrittenStep[];
  /** Wires to lay once the robot stands: they are cut by the list in step 1. */
  wires: number;
  /** Every tool the written steps ask for, each once. */
  tools: string[];
}

function kitOf(parts: PartInstance[], lookup: ModuleLookup): KitLine[] {
  const lines = new Map<string, KitLine>();
  for (const part of parts) {
    const def = lookup(part.moduleId);
    const line = lines.get(part.moduleId) ?? { moduleId: part.moduleId, name: def?.name ?? part.moduleId, quantity: 0, refs: [], made: !!def?.manufacturing, group: groupOf(part, def), fastener: def?.category === 'fastener' };
    line.quantity++;
    line.refs.push(part.id);
    lines.set(part.moduleId, line);
  }
  return [...lines.values()].sort((a, b) => Number(a.fastener) - Number(b.fastener) || PART_GROUPS.indexOf(a.group) - PART_GROUPS.indexOf(b.group) || b.quantity - a.quantity || a.name.localeCompare(b.name));
}

export function assemblyPlan(project: Project, lookup: ModuleLookup): AssemblyPlan {
  const wire = (part: PartInstance) => groupOf(part, lookup(part.moduleId)) === 'wiring';
  // A test pad is copper of its board, not a piece to fit.
  const solid = project.parts.filter((p) => !wire(p) && !lookup(p.moduleId)?.boardLand);
  const own = (id: string | undefined) => solid.filter((p) => p.assemblyId === id);
  const jointsIn = (ids: Set<string>) => project.mates.filter((m) => m.joint && ids.has(m.a.partId) && ids.has(m.b.partId)).length;

  /** What a sub-assembly is made of, so that two built alike are told as one stage. */
  const signature = (a: Assembly): string => {
    const kinds = own(a.id).map((p) => p.moduleId).sort();
    const subs = childAssemblies(project, a.id).map(signature).sort();
    return JSON.stringify([kinds, subs]);
  };

  const stages: AssemblyStage[] = [];
  const stage = (id: string, title: string, path: string, copies: string[], count: number, parts: PartInstance[], takes: string[]): void => {
    const kit = kitOf(parts, lookup);
    if (!kit.length && !takes.length) return;
    stages.push({ id, title, path, copies, count, kit, takes, joints: jointsIn(new Set(parts.map((p) => p.id))), pieces: parts.length });
  };

  /**
   * Children first: a sub-assembly is built before the one it goes into; siblings built alike are one stage.
   * `times` is how many alike parents this one stands for. Returns what the parent takes.
   */
  const walk = (parentId: string | undefined, times: number): string[] => {
    const alike = new Map<string, Assembly[]>();
    for (const a of childAssemblies(project, parentId)) alike.set(signature(a), [...(alike.get(signature(a)) ?? []), a]);
    const takes: string[] = [];
    for (const group of alike.values()) {
      const [first] = group;
      const inner = walk(first.id, times * group.length);
      // The copies' own children were walked through the first of them: they are built alike.
      const names = group.map((a) => a.name);
      const title = names.length > 2 ? `${names[0]} … ${names[names.length - 1]}` : names.join(' and ');
      const path = assemblyPath(project, first.id).slice(0, -1).map((a) => a.name);
      stage(first.id, title, [project.name, ...path].join(' › '), names, times * group.length, own(first.id), inner);
      takes.push(names.length > 1 ? `${names.length} × ${first.name.replace(/\s*\d+$/, '') || first.name}` : first.name);
    }
    return takes;
  };
  const top = walk(undefined, 1);
  stage('robot', project.name, 'Everything joined', [project.name], 1, own(undefined), top);

  const byId = new Map(project.parts.map((p) => [p.id, p]));
  const steps: WrittenStep[] = (project.assemblySteps ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    ...(s.text ? { text: s.text } : {}),
    ...(s.assemblyId ? { assembly: project.assemblies.find((a) => a.id === s.assemblyId)?.name ?? s.assemblyId, assemblyId: s.assemblyId } : {}),
    parts: (s.parts ?? []).filter((id) => byId.has(id)),
    kit: kitOf((s.parts ?? []).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])), lookup),
    tools: s.tools ?? [],
  }));

  return { stages, steps, wires: project.parts.filter(wire).length, tools: [...new Set(steps.flatMap((s) => s.tools))] };
}

/** The parts no written step fits: what its designer still has to place in the sequence. Fasteners are not counted. */
export function unfitted(project: Project, lookup: ModuleLookup): PartInstance[] {
  const named = new Set((project.assemblySteps ?? []).flatMap((s) => s.parts ?? []));
  return project.parts.filter((p) => {
    const def = lookup(p.moduleId);
    return !named.has(p.id) && def?.category !== 'fastener' && groupOf(p, def) !== 'wiring' && !def?.boardLand;
  });
}
