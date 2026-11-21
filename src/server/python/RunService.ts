import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { describeTarget, sshArgs, unpackCommand } from '@core/deploy';
import type { PythonInterpreterInfo, RunState } from '@core/protocol';
import { PYTHON_ENVIRONMENT_SETTING, type PythonEnvironment } from '@core/pythonEnvironment';
import type { ProjectStore } from '../store';
import { killTree, spawnHosted } from './hosted';
import { findInterpreters, interpreterEnvironment, probe } from './interpreters';
import { controllerFiles, runRoot, writeSourceTree, type BesideFile } from './sourceTree';

/** What is kept of a job's output: enough to scroll back, bounded. */
const KEEP = 300_000;

export interface PythonRuntime {
  interpreter: PythonInterpreterInfo;
  environment?: PythonEnvironment;
  env: Record<string, string>;
}

interface InterpreterSelection {
  list: PythonInterpreterInfo[];
  chosen: PythonInterpreterInfo | null;
  environment?: PythonEnvironment;
  problem?: string;
}

interface PythonRunRequest {
  partId: string;
  path: string;
  revision: number;
  folder: string;
  runtime: PythonRuntime;
}

/**
 * The Run console (brief 126): a Python file run in the project's selected environment, or with the
 * default interpreter, a Linux controller's files deployed to the device over SSH, or a program an
 * extension of the project brings (brief 133, started by src/server/extensions).
 * One job at a time; the files are the project's as they are now, written to a folder of their
 * own (with the generated pin map). Events: "state" (RunState), "output" (text).
 */
export class RunService extends EventEmitter {
  state: RunState = { kind: null, running: false };
  private child: ChildProcess | null = null;
  private stopping = false;
  private text = '';
  private found: PythonInterpreterInfo[] | null = null;
  private chosen: PythonInterpreterInfo | null;

  /** `beside`: the files that go with a controller's code as they are — the AI models that run on it (server/ai). */
  constructor(private store: ProjectStore, private dataDir: string, private beside: (partId: string) => BesideFile[] = () => [], private environments?: { get(id: string): PythonEnvironment | undefined }) {
    super();
    this.chosen = this.readChoice();
  }

  /** The installed interpreters and the computer's default choice. */
  async systemInterpreters(refresh = false): Promise<InterpreterSelection> {
    if (!this.found || refresh) this.found = await findInterpreters();
    const list = this.chosen && !this.found.some((i) => i.path === this.chosen!.path) ? [...this.found, this.chosen] : this.found;
    return { list, chosen: this.chosen ?? list[0] ?? null };
  }

  /** Installed interpreters and the one runs of this project use. */
  async interpreters(refresh = false): Promise<InterpreterSelection> {
    const system = await this.systemInterpreters(refresh);
    const selected = this.selectedEnvironment();
    return selected ? { ...system, ...selected } : system;
  }

  /** The selected environment, if the project explicitly names one (used by generic script commands). */
  projectInterpreter(): PythonRuntime | null {
    const selected = this.selectedEnvironment();
    if (!selected) return null;
    if (!selected.chosen) throw new Error(selected.problem);
    return { interpreter: selected.chosen, environment: selected.environment, env: interpreterEnvironment(selected.chosen.path) };
  }

  /** The exact interpreter to start, or an actionable error if it cannot be used. */
  async requireInterpreter(): Promise<PythonRuntime> {
    const selected = this.projectInterpreter();
    if (selected) return selected;
    const { chosen } = await this.systemInterpreters();
    if (!chosen) throw new Error('No Python interpreter was found on this computer. Install Python (python.org), then choose it in Settings → Environments.');
    return { interpreter: chosen, env: {} };
  }

  /** Projects using the system default run with this interpreter (remembered on this computer). */
  async choose(path: string): Promise<PythonInterpreterInfo> {
    if (typeof path !== 'string' || !path.trim()) throw new Error('Give the path of a Python interpreter (python.exe).');
    const known = (this.found ?? []).find((i) => i.path === path.trim());
    const version = known?.version ?? (await probe(path.trim()));
    if (!version) throw new Error(`${path} does not answer as Python: choose python.exe (or python3) of an installed Python.`);
    this.chosen = known ?? { path: path.trim(), version, source: 'added' };
    writeFileSync(join(this.dataDir, 'python.json'), JSON.stringify({ interpreter: this.chosen }, null, 2));
    return this.chosen;
  }

  /** Resolve the project and interpreter before asking a person to let an agent start them. */
  async prepareRun(partId: string, path: string): Promise<PythonRunRequest> {
    if (typeof path !== 'string' || !/\.py$/i.test(path)) throw new Error('Only a Python file (.py) is run here; a sketch is built and uploaded.');
    this.ensureIdle();
    const { rev: revision, folderPath: folder } = this.store;
    const runtime = await this.requireInterpreter();
    if (revision !== this.store.rev || folder !== this.store.folderPath) throw new Error('The project changed before Python started. Try again.');
    if (!controllerFiles(this.store.project, this.store.lookup, partId).some((file) => file.path === path)) throw new Error(`${partId} has no file ${path}.`);
    return { partId, path, revision, folder, runtime };
  }

  /** Runs a Python file of a controller on this computer, in a folder that holds the controller's files. */
  async run(partId: string, path: string, approved?: PythonRunRequest): Promise<RunState> {
    const request = approved ?? await this.prepareRun(partId, path);
    const runtime = approved ? await this.requireInterpreter() : request.runtime;
    if (request.partId !== partId || request.path !== path || request.revision !== this.store.rev || request.folder !== this.store.folderPath) throw new Error('The project changed before Python started. Review the run and try again.');
    if (request.runtime.interpreter.path !== runtime.interpreter.path || request.runtime.interpreter.version !== runtime.interpreter.version || request.runtime.environment?.id !== runtime.environment?.id) throw new Error('The Python environment changed before the run started. Review the run and try again.');
    this.ensureIdle();
    const { dir, files } = writeSourceTree(runRoot(this.dataDir), this.store.project, this.store.lookup, partId, this.beside(partId));
    if (!files.includes(path)) throw new Error(`${partId} has no file ${path}.`);
    const { interpreter, environment, env } = runtime;
    const profile = environment ? `${environment.name} · ` : '';
    return this.start({ kind: 'run', partId, path, label: `python ${path}` }, `${interpreter.path} -u ${path}   (${profile}Python ${interpreter.version}, in a copy of ${partId}'s files)\n`, () =>
      // Hosted: a program that opens a window of its own (a control panel) is seen.
      spawnHosted(interpreter.path, ['-u', path], { cwd: dir, env: { ...process.env, ...env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' } }),
    );
  }

  /** Starts a program the project brings — a button of an extension — as the console's job. */
  launch(job: { extension: string; action: string; label: string }, header: string, start: () => ChildProcess): RunState {
    this.ensureIdle();
    return this.start({ kind: 'tool', ...job }, header, start);
  }

  /** Copies a Linux controller's files to its device with the system's tar and ssh (the person's SSH key; never a password). */
  async deploy(partId: string): Promise<RunState> {
    this.ensureIdle();
    const part = this.store.project.parts.find((p) => p.id === partId);
    const target = part?.build?.deploy;
    if (!target) throw new Error(`${partId} has no device to deploy to: set its host and folder first (Code place → Deploy, or set_deploy_target).`);
    const { dir, files } = writeSourceTree(runRoot(this.dataDir), this.store.project, this.store.lookup, partId, this.beside(partId));
    const where = describeTarget(target);
    return this.start({ kind: 'deploy', partId, label: `Deploy ${partId} to ${where}` }, `Copying ${files.length} files of ${partId} (${files.join(', ')}) to ${where} …\n`, () => {
      const ssh = spawn('ssh', [...sshArgs(target), unpackCommand(target.path)], { windowsHide: true });
      const tar = spawn('tar', ['-cf', '-', '-C', dir, '.'], { windowsHide: true });
      tar.stdout.pipe(ssh.stdin);
      tar.stderr.on('data', (b: Buffer) => this.take(b.toString('utf8')));
      tar.on('error', (e) => this.take(`tar could not start: ${e.message}\n`));
      return ssh;
    }, (code) => {
      if (code === 0) return `Deployed to ${where}. On the device: cd ${target.path} && python3 main.py\n`;
      // Say what to do about the failure ssh reported, not a guess.
      if (/permission denied|publickey|host key verification/i.test(this.text)) return `The device did not let Robot Studio in. It signs in with your SSH key and never asks for a password: run  ssh-copy-id ${target.host}  once in a terminal (and  ssh ${target.host}  once to accept the device's key).\n`;
      if (/could not resolve|connection refused|timed out|no route|unreachable/i.test(this.text)) return `The device did not answer at ${target.host}${target.port ? ` port ${target.port}` : ''}: is it on, on this network, with SSH enabled (raspi-config → Interface options → SSH)?\n`;
      return 'The copy did not finish; what ssh said is above.\n';
    });
  }

  stop(): void {
    if (!this.child) return;
    this.stopping = true;
    // A run is hosted by a shell, and a tool may be a script that started the real program: all of it goes.
    killTree(this.child);
  }

  /** A line to the running program's input. */
  send(text: string): void {
    if (!this.child?.stdin || this.state.kind === 'deploy' || !this.state.running) throw new Error('No program is running to type into.');
    if (typeof text !== 'string' || text.length > 4096) throw new Error('Send at most 4096 characters at a time.');
    this.child.stdin.write(`${text}\n`);
    this.take(`${text}\n`);
  }

  read(chars = 20_000): string {
    return this.text.slice(-Math.max(0, chars));
  }

  close(): void {
    this.stop();
  }

  private ensureIdle(): void {
    if (this.state.running) throw new Error(`${this.state.label} is still running: stop it first.`);
  }

  private start(job: Omit<RunState, 'running' | 'startedAt'>, header: string, launch: () => ChildProcess, footer?: (code: number | null) => string): RunState {
    this.text = '';
    this.stopping = false;
    this.set({ ...job, running: true, startedAt: Date.now() });
    this.take(header);
    const child = launch();
    this.child = child;
    child.stdout?.on('data', (b: Buffer) => this.take(b.toString('utf8')));
    child.stderr?.on('data', (b: Buffer) => this.take(b.toString('utf8')));
    let failed: string | undefined;
    let ended = false;
    const end = (exit: number | null) => {
      if (ended) return;
      ended = true;
      if (this.child === child) this.child = null;
      // A job that was stopped ended with whatever the kill left it; it is told as stopped.
      const code = this.stopping ? null : exit;
      this.stopping = false;
      if (footer && !failed) this.take(footer(code));
      this.take(`\n${failed ?? (code === null ? 'Stopped.' : `Ended with exit code ${code}.`)}\n`);
      this.set({ ...this.state, running: false, exitCode: code, ...(failed ? { error: failed } : {}) });
    };
    child.on('error', (e: NodeJS.ErrnoException) => {
      failed = e.code === 'ENOENT' ? `${job.kind === 'deploy' ? 'ssh' : job.kind === 'tool' ? 'The program' : 'The interpreter'} could not be started (${e.message}).${job.kind === 'deploy' ? ' Windows: Settings → System → Optional features → OpenSSH Client.' : ''}` : e.message;
      // A program that never started does not always send "close": end the job here.
      if (child.pid === undefined) end(null);
    });
    child.on('close', (code) => end(code));
    return this.state;
  }

  private take(text: string): void {
    this.text = (this.text + text).slice(-KEEP);
    this.emit('output', text);
  }

  private set(state: RunState): void {
    this.state = state;
    this.emit('state', state);
  }

  private selectedEnvironment(): Omit<InterpreterSelection, 'list'> | null {
    const id = this.store.project.preferences?.[PYTHON_ENVIRONMENT_SETTING];
    if (!id) return null;
    const environment = this.environments?.get(id);
    if (!environment) return { chosen: null, problem: `Python environment "${id}" is missing on this computer. Select an environment in Settings → Environments.` };
    if (!environment.available || !environment.version || !isAbsolute(environment.interpreter) || !existsSync(environment.interpreter)) {
      return { environment, chosen: null, problem: `Python environment "${environment.name}" is unavailable at ${environment.interpreter}. Repair it or select another in Settings → Environments.` };
    }
    return { environment, chosen: { path: environment.interpreter, version: environment.version, source: 'added' } };
  }

  private readChoice(): PythonInterpreterInfo | null {
    const file = join(this.dataDir, 'python.json');
    try {
      return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).interpreter ?? null) : null;
    } catch {
      return null;
    }
  }
}
