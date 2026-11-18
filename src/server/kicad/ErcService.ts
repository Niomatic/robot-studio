import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ercSourceKey, type ErcViolation, type SchematicErcResult } from '@core/schematicErc';
import type { ModuleLookup, PinRef, Project } from '@core/types';
import type { Jobs } from '../jobs/Jobs';
import type { ProjectStore } from '../store';
import { writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { processFailure, runKicad } from './process';
import { parseReport } from './report';
import { generateSchematic } from './schematic';

/** The most violations kept of one check: a schematic with more has one cause, and the list stays quick to draw. */
const KEPT = 2000;

/** KiCad's ERC of a project's whole schematic, every page of every board and the devices: its violations with their pins. */
export async function nativeSchematicErc(project: Project, lookup: ModuleLookup, options: { toolsDir?: string; signal?: AbortSignal } = {}): Promise<{ version: string; violations: ErcViolation[] }> {
  const cli = await locateKicad(options.toolsDir, options.signal);
  if (!cli.available || !cli.supported || !cli.path) throw new Error(cli.error ?? 'KiCad 9 or newer runs the electrical rule check, and it was not found on this computer.');
  const generated = await generateSchematic(project, lookup);
  options.signal?.throwIfAborted();
  const folder = await mkdtemp(join(tmpdir(), 'robot-sch-erc-'));
  try {
    const root = writeSchematicFiles(folder, generated);
    const report = join(folder, 'erc.json');
    const result = await runKicad(cli.path, ['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', report, root], { timeoutMs: 120_000, signal: options.signal, cwd: dirname(root) });
    if (![0, 5].includes(result.code ?? -1) || result.error || result.timedOut || result.cancelled) throw new Error(`KiCad's electrical rule check failed: ${processFailure(result)}`);
    const parsed = parseReport(await readFile(report, 'utf8'), 'erc', project, generated.uuidParts, generated.uuidPins);
    if (result.code === 5 && parsed.ok) throw new Error('KiCad reported rule violations but its report holds none: the check could not be read.');
    const violations = parsed.findings.slice(0, KEPT).map((finding, index): ErcViolation => {
      const pins = finding.items.map((item) => generated.uuidPins[item.uuid]).filter((pin): pin is PinRef => !!pin);
      return {
        id: String(index + 1), rule: finding.code.replace(/^kicad\.erc\./, ''), severity: finding.severity, message: finding.message, excluded: finding.excluded,
        parts: [...new Set([...finding.parts, ...pins.map((pin) => pin.partId)])], nets: finding.nets,
        pins: pins.filter((pin, i) => pins.findIndex((other) => other.partId === pin.partId && other.pinId === pin.pinId) === i),
      };
    });
    return { version: parsed.version, violations };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/**
 * KiCad's electrical rule check of the open project's schematic, run when asked (brief 166, S2), its answer kept and told to
 * every window ('result'). One result for the whole robot: nets join boards, and KiCad checks the pages together.
 */
export class ErcService extends EventEmitter {
  private result: SchematicErcResult | null = null;

  constructor(private store: ProjectStore, private jobs: Jobs, private toolsDir?: string) {
    super();
    store.on('project', this.forget);
  }

  /** A result of a project that is no longer open is dropped. */
  private forget = () => {
    if (this.result && this.result.projectId !== this.store.project.id) { this.result = null; this.emit('result', null); }
  };

  /** The last check, and whether the schematic changed since. */
  get(): (SchematicErcResult & { stale: boolean }) | null {
    if (!this.result) return null;
    return { ...this.result, stale: this.result.key !== ercSourceKey(this.store.project, this.store.lookup) };
  }

  /** What the windows are told when they connect. */
  get current(): SchematicErcResult | null { return this.result; }

  run(input: { projectId?: string } = {}): Promise<SchematicErcResult> {
    if (input.projectId !== undefined && input.projectId !== this.store.project.id) throw new Error('The project changed before the rule check. Run it again on the open project.');
    return this.jobs.run({ key: 'sch.erc', label: 'Electrical rule check', place: 'schematic', cancellable: true }, async (job) => {
      const started = Date.now(), project = this.store.project, lookup = this.store.lookup, rev = this.store.rev;
      const key = ercSourceKey(project, lookup);
      job.progress(.2, 'KiCad checks the schematic');
      const native = await nativeSchematicErc(project, lookup, { toolsDir: this.toolsDir, signal: job.signal });
      job.check();
      if (this.store.rev !== rev || this.store.project.id !== project.id) throw new Error('The schematic changed while it was being checked; nothing was kept. Run the check again.');
      this.result = { projectId: project.id, key, ranAt: Date.now(), ms: Date.now() - started, engine: 'kicad', version: native.version, violations: native.violations };
      this.emit('result', this.result);
      return this.result;
    });
  }

  close(): void { this.store.off('project', this.forget); }
}
