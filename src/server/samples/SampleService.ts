import { routeRequest } from '@core/boardCircuit';
import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import { HEXAPOD, buildHexapod, hexapodModules } from '@core/samples/hexapod';
import type { Project } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import type { SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';

export const SAMPLES = [HEXAPOD] as const;

/**
 * Builds the sample robots. A sample is assembled in memory — its made parts through the
 * CAD kernel, its board routed by the EDA core, everything else through ordinary commands
 * — and then opened as a new project, so the window shows the finished robot rather than
 * a thousand edits.
 */
export class SampleService {
  constructor(private store: ProjectStore, private solids: SolidService, private eda: EdaApi) {}

  /** The hexapod as a project, without opening it. */
  async buildHexapod(): Promise<Project> {
    let project = createProject(HEXAPOD.name);
    const run = (cmd: Command) => {
      const out = applyCommand(project, cmd, this.store.libraryLookup);
      project = out.project;
      return out.result;
    };
    for (const input of hexapodModules()) run({ type: 'module.define', module: (await this.solids.prepare(input)).def });
    buildHexapod(run, () => ({ project, lookup: makeLookup(project, this.store.libraryLookup) }));
    const routed = await this.eda.route(routeRequest(project, makeLookup(project, this.store.libraryLookup)));
    run({ type: 'pcb.route.set', traces: routed.traces, vias: routed.vias });
    return project;
  }

  async open(id: string, origin: string): Promise<{ file: string; name: string; parts: number }> {
    if (id !== HEXAPOD.id) throw new Error(`Unknown sample "${id}". Samples: ${SAMPLES.map((s) => s.id).join(', ')}.`);
    const project = await this.buildHexapod();
    return { file: this.store.adopt(project, origin), name: project.name, parts: project.parts.length };
  }
}
