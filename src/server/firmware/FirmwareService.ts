import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { choosePort } from '@core/programFlow';
import type { BuildResult, FirmwareState, JobInfo, JobKind, ToolchainStatus } from '@core/protocol';
import { buildSketch, type Sketch } from '@core/sketch';
import type { ProjectStore } from '../store';
import { installCli } from './CliInstaller';
import { locateCli, type LocatedCli } from './CliLocator';
import { readCompileOutput } from './CompileOutput';
import { writeSketch, type SketchPaths } from './SketchWorkspace';
import { ARDUINO_CLI, cliAssetForThisPlatform, indexArgs, isAllowedCore } from './releases';

type Log = (text: string) => void;

const LOG_LIMIT = 40_000;

/** What a sketch is built from: its files and its board. A compiled program belongs to exactly this. */
const sketchKey = (sketch: Sketch): string => createHash('sha256').update(JSON.stringify([sketch.fqbn, sketch.files])).digest('hex');

/**
 * Builds and uploads controller firmware. Orchestration only: finding the tool, running
 * it, writing files and reading its output each live in their own module next to this one.
 *
 * Events: "state" (toolchain / job / results changed), "log" (jobId, text).
 */
export class FirmwareService extends EventEmitter {
  private located: LocatedCli | null = null;
  private toolchain: ToolchainStatus;
  private job: JobInfo | null = null;
  private results: Record<string, BuildResult> = {};
  private lastFailure: FirmwareState['lastFailure'];
  private jobSeq = 0;
  /** Where each controller's last good compile is, and what it was compiled from. */
  private built = new Map<string, { key: string; buildPath: string; name: string }>();
  private readonly toolsDir: string;
  private readonly buildRoot: string;

  constructor(private store: ProjectStore, dataDir: string) {
    super();
    this.toolsDir = join(dataDir, 'tools');
    this.buildRoot = join(dataDir, 'build');
    this.toolchain = this.missing();
  }

  get state(): FirmwareState {
    return { toolchain: this.toolchain, job: this.job, results: this.results, ...(this.lastFailure ? { lastFailure: this.lastFailure } : {}) };
  }

  // ───────────── toolchain ─────────────

  private installable(): ToolchainStatus['installable'] {
    const asset = cliAssetForThisPlatform();
    return asset ? { version: ARDUINO_CLI.version, sizeBytes: asset.size, source: ARDUINO_CLI.source } : null;
  }

  private missing(error?: string): ToolchainStatus {
    return { available: false, managed: false, installable: this.installable(), cores: [], ports: [], ...(error ? { error } : {}) };
  }

  /** Looks for the tool again and re-reads installed board packages and connected ports. */
  async refresh(): Promise<ToolchainStatus> {
    try {
      this.located = await locateCli(this.toolsDir);
      if (!this.located) this.toolchain = this.missing();
      else {
        const { cli, version, managed } = this.located;
        const [cores, ports] = await Promise.all([cli.cores(), cli.ports()]);
        this.toolchain = { available: true, path: cli.path, version, managed, installable: this.installable(), cores, ports };
      }
    } catch (e) {
      this.toolchain = this.missing((e as Error).message);
    }
    this.emit('state');
    return this.toolchain;
  }

  private requireCli(): LocatedCli {
    if (!this.located) throw new Error('The firmware toolchain (arduino-cli) is not installed. Install it first: Firmware workspace → "Install toolchain", or the install_toolchain tool.');
    return this.located;
  }

  private requireCore(core: string): void {
    if (!this.toolchain.cores.some((c) => c.id === core)) {
      throw new Error(`The board package "${core}" is not installed. Install it first: Firmware workspace → "Install board package", or install_toolchain with this partId.`);
    }
  }

  private sketchOf(partId: string): Sketch {
    return buildSketch(this.store.project, this.store.lookup, partId);
  }

  // ───────────── jobs ─────────────

  /** Only one toolchain job runs at a time; its output is streamed as "log" events. */
  private async runJob<T>(kind: JobKind, label: string, partId: string | undefined, work: (log: Log) => Promise<T>): Promise<T> {
    if (this.job) throw new Error(`Busy: "${this.job.label}" is still running. Try again when it finishes.`);
    const job: JobInfo = { id: ++this.jobSeq, kind, label, startedAt: new Date().toISOString(), ...(partId ? { partId } : {}) };
    this.job = job;
    this.lastFailure = undefined;
    this.emit('state');
    try {
      return await work((text) => this.emit('log', job.id, text));
    } catch (e) {
      this.lastFailure = { label, message: (e as Error).message };
      this.emit('log', job.id, `\n${this.lastFailure.message}\n`);
      throw e;
    } finally {
      this.job = null;
      this.emit('state');
    }
  }

  installToolchain(): Promise<ToolchainStatus> {
    return this.runJob('install-cli', `Install arduino-cli ${ARDUINO_CLI.version}`, undefined, async (log) => {
      if (!(await locateCli(this.toolsDir))) await installCli(this.toolsDir, log);
      return this.refresh();
    });
  }

  /** Installs the board package the given controller needs (e.g. arduino:avr for a Nano). */
  installCoreFor(partId: string): Promise<ToolchainStatus> {
    const { core } = this.sketchOf(partId);
    if (!isAllowedCore(core)) throw new Error(`Board package "${core}" is not on Robot Studio's allow-list, so it will not be downloaded. Install it yourself with arduino-cli if you trust its source.`);
    const { cli } = this.requireCli();
    return this.runJob('install-core', `Install board package ${core}`, partId, async (log) => {
      const index = indexArgs(core);
      const update = await cli.updateIndex(index, log);
      if (update.code !== 0) throw new Error(`Could not update the board index: ${update.stderr.trim() || update.stdout.trim()}`);
      const install = await cli.installCore(core, index, log);
      if (install.code !== 0) throw new Error(`Installing ${core} failed: ${install.stderr.trim() || install.stdout.trim()}`);
      return this.refresh();
    });
  }

  // ───────────── build & upload ─────────────

  private async compile(sketch: Sketch, action: BuildResult['action'], log: Log): Promise<{ result: BuildResult; paths: SketchPaths }> {
    const { cli } = this.requireCli();
    this.requireCore(sketch.core);
    const started = Date.now();
    const paths = writeSketch(this.buildRoot, this.store.project.id, sketch);
    log(`Compiling ${sketch.partId} (${sketch.main}) for ${sketch.fqbn}…\n`);
    const out = readCompileOutput(await cli.compile(paths.dir, sketch.fqbn, paths.buildPath, indexArgs(sketch.core)), paths.dir);
    if (out.log) log(`${out.log}\n`);
    if (out.ok) this.built.set(sketch.partId, { key: sketchKey(sketch), buildPath: paths.buildPath, name: sketch.name });
    const errors = out.diagnostics.filter((d) => d.severity === 'error').length;
    const size = out.size ? `${out.size.flash} bytes of flash${out.size.flashMax ? ` (${Math.round((100 * out.size.flash) / out.size.flashMax)} %)` : ''}` : '';
    const result: BuildResult = {
      ok: out.ok,
      compiled: out.ok,
      action,
      partId: sketch.partId,
      fqbn: sketch.fqbn,
      diagnostics: out.diagnostics,
      ...(out.size ? { size: out.size } : {}),
      summary: out.ok ? `Compiled${size ? ` — ${size}` : ''}.` : errors ? `Compile failed with ${errors} error${errors === 1 ? '' : 's'}.` : 'Compile failed — see the log.',
      log: out.log.slice(-LOG_LIMIT),
      durationMs: Date.now() - started,
      finishedAt: new Date().toISOString(),
    };
    return { result, paths };
  }

  /**
   * The compiled program of a controller (.bin, .hex, .uf2, .elf), when it was compiled in
   * this session from the sources and board it has now; none when it was not, or has changed since.
   */
  binaries(partId: string): { file: string; path: string }[] {
    const built = this.built.get(partId);
    if (!built || !existsSync(built.buildPath)) return [];
    let key: string;
    try {
      key = sketchKey(this.sketchOf(partId));
    } catch {
      return [];
    }
    if (key !== built.key) return [];
    return readdirSync(built.buildPath)
      .filter((file) => file.startsWith(`${built.name}.ino.`) && /\.(bin|hex|uf2|elf)$/.test(file))
      .map((file) => ({ file, path: join(built.buildPath, file) }));
  }

  private finish(result: BuildResult): BuildResult {
    this.results = { ...this.results, [result.partId]: result };
    return result;
  }

  build(partId: string): Promise<BuildResult> {
    const sketch = this.sketchOf(partId);
    return this.runJob('build', `Build ${partId}`, partId, async (log) => this.finish((await this.compile(sketch, 'build', log)).result));
  }

  /**
   * The port to flash: the one chosen for this controller, else the single connected
   * board the toolchain recognises as this model. Unidentified ports are never guessed.
   */
  resolvePort(partId: string, explicit?: string): string {
    const sketch = this.sketchOf(partId);
    if (explicit) return explicit;
    const chosen = this.store.project.parts.find((p) => p.id === partId)?.build?.port;
    const { port, problem } = choosePort(this.toolchain.ports, sketch.fqbn, chosen, partId);
    if (!port || problem) throw new Error(problem ?? `No port found for ${partId}.`);
    return port;
  }

  /** Compiles, then flashes the board. Refreshes the port list first so a just-plugged board is seen. */
  async upload(partId: string, explicitPort?: string): Promise<BuildResult> {
    const sketch = this.sketchOf(partId);
    await this.refresh();
    const port = this.resolvePort(partId, explicitPort);
    return this.runJob('upload', `Upload to ${partId} on ${port}`, partId, async (log) => {
      const { result, paths } = await this.compile(sketch, 'upload', log);
      if (!result.ok) return this.finish(result);
      log(`Uploading to ${port}…\n`);
      // Whatever holds the port (the serial monitor) lets go of it now.
      this.emit('port', port);
      const started = Date.now();
      const run = await this.requireCli().cli.upload(paths.dir, sketch.fqbn, port, paths.buildPath, indexArgs(sketch.core), log);
      const ok = run.code === 0;
      const tail = (run.stderr.trim() || run.stdout.trim()).split(/\r?\n/).pop() ?? '';
      return this.finish({
        ...result,
        ok,
        port,
        summary: ok ? `Uploaded to ${partId} on ${port}.` : `Upload to ${port} failed${run.timedOut ? ' (timed out)' : ''}: ${tail || 'see the log'}`,
        log: `${result.log}\n${run.stdout}${run.stderr}`.slice(-LOG_LIMIT),
        durationMs: result.durationMs + (Date.now() - started),
        finishedAt: new Date().toISOString(),
      });
    });
  }
}
