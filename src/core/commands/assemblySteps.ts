import type { AssemblyStep, Project } from '../types';

/**
 * Commands on the assembly steps (brief 174): how the robot is put together, in the order it is done, as
 * whoever designs it writes it. The whole sequence is given at once — an order is one thing, not a list of
 * separate edits — and null takes it away, leaving the outline the sub-assemblies give.
 */

/** A step as it is given: a part named by its designator, a sub-assembly by its id or its name. */
export interface AssemblyStepInput {
  title: string;
  text?: string;
  assembly?: string;
  parts?: string[];
  tools?: string[];
}

export type AssemblyStepsCommand = { type: 'assembly.steps.set'; steps: AssemblyStepInput[] | null };

export const MAX_ASSEMBLY_STEPS = 200;

const line = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max);

export function applyAssemblyStepsCommand(p: Project, cmd: AssemblyStepsCommand): Record<string, unknown> {
  if (cmd.steps === null) {
    const had = p.assemblySteps?.length ?? 0;
    delete p.assemblySteps;
    return { steps: 0, removed: had };
  }
  if (!Array.isArray(cmd.steps) || !cmd.steps.length || cmd.steps.length > MAX_ASSEMBLY_STEPS) throw new Error(`steps is the whole sequence, in the order it is done: 1 to ${MAX_ASSEMBLY_STEPS} steps (null takes the written steps away).`);
  const parts = new Set(p.parts.map((x) => x.id));
  const fitted = new Map<string, number>();
  const steps: AssemblyStep[] = cmd.steps.map((given, i) => {
    const at = `Step ${i + 1}`;
    const title = line(given?.title, 120);
    if (!title) throw new Error(`${at} needs a title: what is done, as an instruction — "Press the bearings into the femur".`);
    const text = line(given.text, 1200);
    let assemblyId: string | undefined;
    if (given.assembly !== undefined) {
      const found = p.assemblies.find((a) => a.id === given.assembly) ?? p.assemblies.find((a) => a.name === given.assembly);
      if (!found) throw new Error(`${at}: there is no sub-assembly "${given.assembly}". Sub-assemblies: ${p.assemblies.map((a) => `${a.id} (${a.name})`).join(', ') || 'none'}. Leave it out for a step on the robot as a whole.`);
      assemblyId = found.id;
    }
    const named = given.parts ?? [];
    if (!Array.isArray(named) || named.length > 400) throw new Error(`${at}: parts is a list of at most 400 designators.`);
    for (const id of named) {
      if (!parts.has(id)) throw new Error(`${at}: there is no part "${id}". Name parts by their designators (get_project lists them).`);
      // A part is fitted once: named in two steps, the builder would look for it twice.
      if (fitted.has(id)) throw new Error(`${at}: ${id} is already fitted in step ${fitted.get(id)! + 1}. A part is named in the one step that fits it.`);
      fitted.set(id, i);
    }
    const tools = given.tools ?? [];
    if (!Array.isArray(tools) || tools.length > 12) throw new Error(`${at}: tools is a list of at most 12 short names ("2.5 mm hex key").`);
    const toolNames = [...new Set(tools.map((t) => line(t, 60)).filter(Boolean))];
    return { id: `S${i + 1}`, title, ...(text ? { text } : {}), ...(assemblyId ? { assemblyId } : {}), ...(named.length ? { parts: [...named] } : {}), ...(toolNames.length ? { tools: toolNames } : {}) };
  });
  p.assemblySteps = steps;
  return { steps: steps.length, partsFitted: fitted.size };
}

/** A step forgets the parts and the sub-assembly that are gone; the step itself, written by a person or an agent, stays. */
export function pruneAssemblySteps(p: Project): void {
  if (!p.assemblySteps?.length) return;
  const parts = new Set(p.parts.map((x) => x.id));
  const assemblies = new Set(p.assemblies.map((a) => a.id));
  for (const step of p.assemblySteps) {
    if (step.assemblyId && !assemblies.has(step.assemblyId)) delete step.assemblyId;
    if (step.parts) {
      step.parts = step.parts.filter((id) => parts.has(id));
      if (!step.parts.length) delete step.parts;
    }
  }
}

/** The assembly steps of a project file, as read: the well-formed ones. */
export function normalizeAssemblySteps(raw: unknown): AssemblyStep[] {
  if (!Array.isArray(raw)) return [];
  const out: AssemblyStep[] = [];
  for (const s of raw.slice(0, MAX_ASSEMBLY_STEPS)) {
    if (!s || typeof s !== 'object' || typeof s.title !== 'string' || !s.title.trim()) continue;
    const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : []);
    out.push({
      id: `S${out.length + 1}`,
      title: s.title,
      ...(typeof s.text === 'string' && s.text ? { text: s.text } : {}),
      ...(typeof s.assemblyId === 'string' && s.assemblyId ? { assemblyId: s.assemblyId } : {}),
      ...(texts(s.parts).length ? { parts: texts(s.parts) } : {}),
      ...(texts(s.tools).length ? { tools: texts(s.tools) } : {}),
    });
  }
  return out;
}
