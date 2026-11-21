import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, normalize, resolve } from 'node:path';
import { isPythonEnvironmentId, type PythonEnvironment, type PythonEnvironmentState } from '@core/pythonEnvironment';
import type { Jobs } from '../jobs/Jobs';
import { installPackage, makeEnvironment } from './environmentProcess';
import type { Interpreter } from './interpreters';

type SavedEnvironment = Omit<PythonEnvironment, 'available'>;

export interface PythonEnvironmentInstall {
  environment: PythonEnvironment;
  packageSpec: string;
}

export interface PythonEnvironmentInstallResult extends PythonEnvironmentInstall {
  output: string;
}

const PACKAGE = /^[a-z\d](?:[a-z\d._-]*[a-z\d])?(?:==[a-z\d][a-z\d.!+_-]*)?$/i;
// pip treats archive-looking arguments as filenames, even without a directory separator.
const ARCHIVE = /\.(?:zip|whl|tar(?:\.(?:bz2|gz|xz|lz|lzma))?|tbz|tgz|txz|tlz)$/i;
const VERSION = /^\d+\.\d+\.\d+$/;
const pathKey = (path: string) => process.platform === 'win32' ? path.toLowerCase() : path;

/** The machine's named Python environments. Projects refer to them by id. */
export class EnvironmentService extends EventEmitter {
  private readonly file: string;
  private readonly root: string;
  private entries: SavedEnvironment[];
  private readError = false;
  private readonly creating = new Set<string>();
  private readonly installing = new Set<string>();

  constructor(dataDir: string, private readonly jobs: Jobs) {
    super();
    this.file = resolve(dataDir, 'python-environments.json');
    this.root = resolve(dataDir, 'environments');
    this.entries = this.read();
  }

  list(): PythonEnvironmentState {
    return { environments: this.entries.map((entry) => this.status(entry)).sort((a, b) => a.name.localeCompare(b.name)) };
  }

  get(id: string): PythonEnvironment | undefined {
    const entry = this.entries.find((item) => item.id === id);
    return entry && this.status(entry);
  }

  async create(name: string, base: Interpreter): Promise<PythonEnvironment> {
    this.ensureWritable();
    const validated = this.name(name);
    const interpreter = pythonPath(base);
    const id = randomUUID();
    const directory = join(this.root, id);
    const entry: SavedEnvironment = { id, name: validated, kind: 'managed', interpreter: this.managedPython(id), version: base.version };
    const key = validated.toLowerCase();
    this.creating.add(key);
    try {
      return await this.jobs.run({ key: `python.environment.create:${id}`, label: `Creating ${validated}` }, async (job) => {
        job.progress(null, `Creating an environment with Python ${base.version}`);
        mkdirSync(this.root, { recursive: true });
        mkdirSync(directory);
        try {
          await makeEnvironment(interpreter, directory);
          if (!this.status(entry).available) throw new Error('Python did not create a usable virtual environment.');
          this.save([...this.entries, entry]);
        } catch (error) {
          if (!this.entries.some((item) => item.id === id) && dirname(directory) === this.root) {
            rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
          }
          throw error;
        }
        return this.status(entry);
      });
    } finally {
      this.creating.delete(key);
    }
  }

  register(name: string, interpreter: Interpreter): PythonEnvironment {
    const path = pythonPath(interpreter);
    const key = interpreterKey(path);
    if (this.entries.some((entry) => interpreterKey(entry.interpreter) === key)) throw new Error('This Python interpreter is already registered.');
    const entry: SavedEnvironment = { id: randomUUID(), name: this.name(name), kind: 'existing', interpreter: path, version: interpreter.version };
    this.save([...this.entries, entry]);
    return this.status(entry);
  }

  rename(id: string, name: string): PythonEnvironment {
    const entry = this.require(id);
    const next = { ...entry, name: this.name(name, id) };
    this.save(this.entries.map((item) => item.id === id ? next : item));
    return this.status(next);
  }

  remove(id: string): PythonEnvironmentState {
    this.require(id);
    this.save(this.entries.filter((entry) => entry.id !== id));
    return this.list();
  }

  /** Captures the target shown for approval. The installation checks it again before starting. */
  prepareInstall(id: string, requested: string): PythonEnvironmentInstall {
    const environment = this.status(this.require(id));
    if (environment.kind !== 'managed') throw new Error('Packages can be installed in environments created by Robot Studio.');
    if (!environment.available) throw new Error(`The Python interpreter for "${environment.name}" is missing.`);
    const packageSpec = typeof requested === 'string' ? requested.trim() : '';
    if (packageSpec.length > 240 || !PACKAGE.test(packageSpec) || ARCHIVE.test(packageSpec)) throw new Error('Enter a package name such as numpy or a pinned version such as numpy==2.1.3.');
    return { environment, packageSpec };
  }

  async install(prepared: PythonEnvironmentInstall): Promise<PythonEnvironmentInstallResult> {
    const { environment, packageSpec } = this.prepareInstall(prepared.environment.id, prepared.packageSpec);
    if (environment.interpreter !== prepared.environment.interpreter || environment.name !== prepared.environment.name) {
      throw new Error('The Python environment changed. Select it again before installing.');
    }
    const directory = this.managedDirectory(environment);
    if (!directory) throw new Error(`The managed Python environment "${environment.name}" could not be located.`);
    this.installing.add(environment.id);
    try {
      return await this.jobs.run({ key: `python.environment.install:${environment.id}`, label: `Installing ${packageSpec}` }, async (job) => {
        job.progress(null, `Installing from PyPI into ${environment.name}`);
        const output = await installPackage(environment.interpreter, directory, packageSpec);
        return { environment, packageSpec, output };
      });
    } finally {
      this.installing.delete(environment.id);
    }
  }

  private name(value: string, except?: string): string {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name || name.length > 80 || /[\x00-\x1f\x7f]/.test(name)) throw new Error('Enter an environment name of 1–80 characters on one line.');
    const key = name.toLowerCase();
    if (this.creating.has(key) || this.entries.some((entry) => entry.id !== except && entry.name.toLowerCase() === key)) throw new Error(`An environment named "${name}" already exists or is being created.`);
    return name;
  }

  private require(id: string): SavedEnvironment {
    const entry = this.entries.find((item) => item.id === id);
    if (!entry) throw new Error('This Python environment is not registered on this computer.');
    if (this.installing.has(id)) throw new Error(`A package is being installed in "${entry.name}". Wait for it to finish.`);
    return entry;
  }

  private managedPython(id: string): string {
    return process.platform === 'win32' ? join(this.root, id, 'Scripts', 'python.exe') : join(this.root, id, 'bin', 'python');
  }

  private status(entry: SavedEnvironment): PythonEnvironment {
    const available = isFile(entry.interpreter) && (entry.kind === 'existing' || this.managedDirectory(entry) !== undefined);
    return { ...entry, available };
  }

  private managedDirectory(entry: SavedEnvironment): string | undefined {
    const root = physicalPath(this.root);
    const bin = dirname(entry.interpreter);
    const actualBin = physicalPath(bin);
    if (!root || !actualBin || !isFile(join(this.root, entry.id, 'pyvenv.cfg'))) return undefined;
    const directory = join(root, entry.id);
    if (pathKey(actualBin) === pathKey(join(directory, basename(bin)))) return directory;
  }

  private read(): SavedEnvironment[] {
    if (!existsSync(this.file)) return [];
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as { format?: unknown; environments?: unknown };
      if (raw?.format !== 1 || !Array.isArray(raw.environments)) throw new Error('Unknown Python environment registry format.');
      const entries: SavedEnvironment[] = raw.environments.map((value: Partial<SavedEnvironment> | null) => {
        if (value && isPythonEnvironmentId(value.id) && typeof value.name === 'string' && typeof value.version === 'string' && VERSION.test(value.version)) {
          const { id, name, version, kind, interpreter } = value;
          if (kind === 'managed') return { id, name, version, kind, interpreter: this.managedPython(id) };
          if (kind === 'existing' && typeof interpreter === 'string' && isAbsolute(interpreter)) return { id, name, version, kind, interpreter };
        }
        throw new Error('Invalid Python environment registry entry.');
      });
      if (new Set(entries.map((entry) => entry.id)).size !== entries.length || new Set(entries.map((entry) => entry.name.toLowerCase())).size !== entries.length) {
        throw new Error('Duplicate Python environment registry entries.');
      }
      return entries;
    } catch {
      this.readError = true;
      return [];
    }
  }

  private ensureWritable(): void {
    if (this.readError) throw new Error(`The Python environment registry could not be read: ${this.file}.`);
  }

  private save(entries: SavedEnvironment[]): void {
    this.ensureWritable();
    mkdirSync(dirname(this.file), { recursive: true });
    const next = `${this.file}.${randomUUID()}.tmp`;
    try {
      writeFileSync(next, JSON.stringify({ format: 1, environments: entries }, null, 2), 'utf8');
      renameSync(next, this.file);
    } finally {
      rmSync(next, { force: true });
    }
    this.entries = entries;
    this.emit('changed', this.list());
  }
}

function isFile(path: string): boolean {
  try { return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false; } catch { return false; }
}

function physicalPath(path: string): string | undefined {
  try { return realpathSync.native(path); } catch { return undefined; }
}

function interpreterKey(path: string): string {
  const bin = dirname(path);
  const target = physicalPath(path) ?? path;
  for (const directory of [bin, physicalPath(bin) ?? bin, dirname(target)]) {
    const prefix = [directory, dirname(directory)].find((dir) => isFile(join(dir, 'pyvenv.cfg')));
    // Venvs can have several executables or symlinks to the same system Python.
    if (prefix) return pathKey(physicalPath(prefix) ?? prefix);
  }
  return pathKey(target);
}

function pythonPath(interpreter: Interpreter): string {
  if (!interpreter || typeof interpreter.path !== 'string' || !isAbsolute(interpreter.path) || !VERSION.test(interpreter.version) || !isFile(interpreter.path)) {
    throw new Error('Choose the executable of an installed Python interpreter.');
  }
  return normalize(interpreter.path);
}
