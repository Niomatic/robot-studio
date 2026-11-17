import type { Issue, ModuleLookup, Project } from '@core/types';

/**
 * One kind of analysis of the design (rule checks, interference, joint sweeps, physics).
 * Diagnostics runs every analyzer after each change and merges what they find.
 */
export interface Analyzer {
  id: string;
  /** What the person reads while it runs: "Interference between parts" (its id without one). */
  label?: string;
  /**
   * The parts of the project its answer depends on. Diagnostics keeps the answer while every one of them is the same
   * object (commands replace only what they change) and the catalogue has not changed: a PCB edit does not stand the
   * robot up in the physics engine again (brief 154). Without it, the analyzer runs after every change.
   */
  depends?(project: Project): readonly unknown[];
  /** `isStale` turns true when the project has changed again: stop early, the result will be thrown away. */
  analyze(project: Project, lookup: ModuleLookup, isStale: () => boolean): Issue[] | Promise<Issue[]>;
}

/** The solids, where they are and how they are joined: what interference, wires, joint travel and physics read. */
export const mechanicalInputs = (project: Project): readonly unknown[] => [project.parts, project.mates, project.assemblies, project.customModules];
/** The boards: their parts, nets, copper and settings. */
export const boardInputs = (project: Project): readonly unknown[] => [project.parts, project.nets, project.pcb, project.boards, project.customModules];
