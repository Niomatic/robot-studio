import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute, relative, resolve } from 'node:path';
import { slicePlan } from '@core/build';
import type { ToolpathMachine, ToolpathSource, ToolpathSummary } from '@core/gcode';
import { slicerName } from '@core/slicing';
import type { ComputeApi } from '../compute/ComputeApi';
import type { SlicerService } from '../slicer/SlicerService';
import type { ProjectStore } from '../store';
import type { WorkshopService } from '../workshop/WorkshopService';

/** The extensions G-code is written under: slicers' and CAM programs'. */
export const GCODE_EXTENSIONS = ['gcode', 'gco', 'g', 'nc', 'ngc', 'tap', 'cnc', 'gc'];
/** The largest file that is simulated: the window holds every move of it. */
const MAX_BYTES = 256 * 1024 * 1024;
const KEEP = 32;

/**
 * The G-code files the window and agents may simulate (brief 211): a part's slice, or a file the person picked. Each is
 * given a token the window fetches it by (/gcode/<token>), so that nothing but a file registered here is ever read.
 * What a program does is worked out in the compute worker and kept while the file is the same.
 */
export class GcodeService {
  private readonly sources = new Map<string, ToolpathSource & { stamp: string }>();
  private readonly summaries = new Map<string, Promise<ToolpathSummary>>();

  constructor(private readonly store: ProjectStore, private readonly slicer: SlicerService, private readonly workshop: WorkshopService, private readonly compute: ComputeApi) {}

  /** The G-code of a part's slice: the one for the machine named, else the newest — out of date or not, which it says. */
  ofSlice(moduleId: string, machine?: string): ToolpathSource {
    const def = this.store.lookup(moduleId);
    const slices = this.slicer.state.slices.filter((s) => s.moduleId === moduleId && (!machine || s.machine === machine));
    const result = slices.sort((a, b) => b.at.localeCompare(a.at))[0];
    if (!result) throw new Error(`${def?.name ?? moduleId} has not been sliced${machine ? ` for ${machine}` : ''} since the app started: slice it first (Build → Make, or slice_part).`);
    const printer = this.workshop.state.machines.find((m) => m.id === result.machine);
    const stale = !def || !printer || slicePlan(def, printer)?.key !== result.key;
    return this.register(result.path, { title: def?.name ?? moduleId, from: 'slice', moduleId, machine: result.machine, slicer: slicerName(result.core), profiles: `${result.printer} · ${result.print}`, at: result.at, stale });
  }

  /** A G-code file on this computer: one the person picked, or one Robot Studio wrote. */
  ofFile(path: string): ToolpathSource {
    if (!isAbsolute(path)) throw new Error(`"${path}" is not a full path.`);
    const ext = extname(path).slice(1).toLowerCase();
    if (!GCODE_EXTENSIONS.includes(ext)) throw new Error(`"${basename(path)}" is not a G-code file: its name ends in ${GCODE_EXTENSIONS.map((e) => `.${e}`).join(', ')}.`);
    return this.register(path, { title: basename(path), from: 'file' });
  }

  /** A file registered here, by its token: what the window may fetch. */
  file(token: string): { path: string; bytes: number } | undefined {
    const source = this.sources.get(token);
    if (!source || !existsSync(source.path)) return undefined;
    return { path: source.path, bytes: statSync(source.path).size };
  }

  /** What the program does, in numbers and words; the machine it is for is held against it. */
  summary(source: ToolpathSource, machineId?: string): Promise<ToolpathSummary> {
    const known = this.sources.get(source.token);
    const id = machineId ?? source.machine;
    const machine = id ? this.workshop.state.machines.find((m) => m.id === id) : undefined;
    const view: ToolpathMachine | undefined = machine && { name: machine.name, kind: machine.kind, size: machine.size };
    const key = `${known?.stamp ?? source.token}|${view ? `${view.kind}:${view.size.join('x')}` : ''}`;
    let summary = this.summaries.get(key);
    if (!summary) {
      summary = this.compute.toolpathSummary(readFileSync(source.path), view);
      this.summaries.set(key, summary);
      summary.catch(() => this.summaries.delete(key));
      if (this.summaries.size > KEEP) this.summaries.delete(this.summaries.keys().next().value!);
    }
    return summary;
  }

  /** Whether a path lies inside a folder. */
  static inside(path: string, folder: string): boolean {
    const rel = relative(resolve(folder), resolve(path));
    return !!rel && !rel.startsWith('..') && !isAbsolute(rel);
  }

  private register(path: string, info: Omit<ToolpathSource, 'token' | 'file' | 'path' | 'bytes'>): ToolpathSource {
    if (!existsSync(path) || !statSync(path).isFile()) throw new Error(`"${path}" is not a file on this computer.`);
    const { size, mtimeMs } = statSync(path);
    if (size > MAX_BYTES) throw new Error(`${basename(path)} is ${(size / 1e6).toFixed(0)} MB: the preview takes G-code up to ${MAX_BYTES / 1024 / 1024} MB.`);
    const stamp = `${resolve(path)}|${size}|${mtimeMs}`;
    // The same file as it was keeps its token, so that a window that has it already need not fetch it again.
    const same = [...this.sources.values()].find((s) => s.stamp === stamp);
    const token = same?.token ?? randomBytes(12).toString('hex');
    const source = { ...info, token, file: basename(path), path, bytes: size, stamp };
    this.sources.delete(token);
    this.sources.set(token, source);
    if (this.sources.size > KEEP) this.sources.delete(this.sources.keys().next().value!);
    const { stamp: _, ...out } = source;
    return out;
  }
}
