import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { routeRequest } from '@core/boardCircuit';
import { staleBoards } from '@core/boardModule';
import { applyCommand, type Command } from '@core/commands';
import { builtBoards } from '../board/BoardRobot';
import { createProject, makeLookup } from '@core/project';
import { clearSchematicEdits } from '@core/schematicEdits';
import type { SampleInfo } from '@core/protocol';
import { HEXAPOD, buildHexapod, hexapodModules } from '@core/samples/hexapod';
import { h1ReferenceRouting } from '@core/samples/hexapod/pcbRouting';
import { h1ReferenceZoneFill } from '@core/samples/hexapod/pcbZonesReference';
import { h1Stitching } from '@core/samples/hexapod/pcbFinishing';
import { h1ReferenceStitching } from '@core/samples/hexapod/pcbStitchingReference';
import { stitchingJob } from '@core/pcbStitching';
import { fillNativeZones, stitchNativeVias } from '../zones/provider';
import type { Project } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import { PackageFolder } from '../package/PackageFolder';
import type { SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';

/**
 * The sample robots. A sample is a project package like any other (docs/project-format.md),
 * kept in the `samples` folder: whatever is in that folder is what can be opened, and it is
 * opened as a copy, through the same reader as any project.
 *
 * The reference hexapod's package is written from its code (src/core/samples/hexapod) by
 * `npm run samples`; `buildHexapod` is that generator, and what the tests check.
 */
export class SampleService {
  private found: SampleInfo[] | null = null;

  constructor(private store: ProjectStore, private solids: SolidService, private eda: EdaApi, readonly dir = join(process.cwd(), 'samples')) {}

  /** The samples that can be opened: every package in the samples folder, by the name of its folder. Looked up once. */
  list(): SampleInfo[] {
    return (this.found ??= this.find());
  }

  private find(): SampleInfo[] {
    if (!existsSync(this.dir)) return [];
    const found: SampleInfo[] = [];
    for (const entry of readdirSync(this.dir, { withFileTypes: true })) {
      const folder = new PackageFolder(join(this.dir, entry.name));
      if (!entry.isDirectory() || !folder.exists) continue;
      try {
        const { name, description } = folder.manifest().project;
        found.push({ id: entry.name, name, description });
      } catch (e) {
        console.error(`[robot-studio] the sample "${entry.name}" cannot be read:`, (e as Error).message);
      }
    }
    return found.sort((a, b) => a.id.localeCompare(b.id));
  }

  /** The hexapod built from its code — its made parts through the CAD kernel, its board routed by the EDA core — without opening it. */
  async buildHexapod(): Promise<Project> {
    let project = createProject(HEXAPOD.name);
    const run = (cmd: Command) => {
      const out = applyCommand(project, cmd, this.store.libraryLookup);
      project = out.project;
      return out.result;
    };
    for (const input of hexapodModules()) run({ type: 'module.define', module: (await this.solids.prepare(input)).def });
    buildHexapod(run, () => ({ project, lookup: makeLookup(project, this.store.libraryLookup) }));
    const request = routeRequest(project, makeLookup(project, this.store.libraryLookup));
    const routed = h1ReferenceRouting(request) ?? await this.eda.route(request);
    run({ type: 'pcb.route.set', traces: routed.traces, vias: routed.vias });
    // Its ground pours are stitched where KiCad's fill and DRC let the vias go (the kept placement when the board is unchanged).
    const stitching = h1Stitching(project), stitchLookup = makeLookup(project, this.store.libraryLookup);
    const vias = h1ReferenceStitching(project, stitchLookup, stitching) ?? (await stitchNativeVias(project, stitchLookup, this.eda, stitchingJob(project, stitching))).vias;
    run({ type: 'pcb.stitching.set', stitching, vias });
    const zoneLookup = makeLookup(project, this.store.libraryLookup);
    const fill = h1ReferenceZoneFill(project, zoneLookup) ?? (await fillNativeZones(project, zoneLookup, this.eda)).fill;
    run({ type: 'pcb.zoneFill.set', fill, expectedSource: fill.source });
    // Its fabrication drawing (brief 159), once its copper is in place: the notes count its holes and its finest track.
    run({ type: 'pcb.drawing.generate' });
    // Its board in the robot is the module its PCB makes (brief 181): measured by the kernel like every made part.
    const boardLookup = makeLookup(project, this.store.libraryLookup);
    run({ type: 'board.sync', built: await builtBoards(project, boardLookup, this.solids, staleBoards(project, boardLookup)) });
    clearSchematicEdits(project);
    return project;
  }

  /** Opens a copy of a sample as a new project; without an id, the first one. */
  async open(id: string | undefined, origin: string): Promise<{ file: string; name: string; parts: number }> {
    const samples = this.list();
    const sample = id === undefined ? samples[0] : samples.find((s) => s.id === id);
    if (!sample) throw new Error(samples.length ? `Unknown sample "${id}". Samples: ${samples.map((s) => s.id).join(', ')}.` : `There are no samples in ${this.dir}.`);
    const file = this.store.openCopy(join(this.dir, sample.id), origin);
    return { file, name: this.store.project.name, parts: this.store.project.parts.length };
  }
}
