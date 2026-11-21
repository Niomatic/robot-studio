import { createHash } from 'node:crypto';
import { closeSync, createReadStream, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { architectureOf, inspectModel, type ByteSource } from '@core/ai/inspect';
import { AI_FOLDER, AI_MODEL_ID, AI_MODEL_ID_RULE, MAX_AI_MODEL_FILES, aiModelOf, bytesText, deployedPath, mainFile, modelBytes, modelFileName, modelFolder, originText, parametersText, projectModels, tensorText } from '@core/ai/models';
import { triedHereText } from '@core/ai/trial';
import { wiredJoints, wiringFromLeapp, wiringText, type PolicyWiring } from '@core/ai/wiring';
import type { AiModel, AiModelFile, AiTask, ModelOrigin } from '@core/ai/types';
import { applyCommand } from '@core/commands';
import type { AiCommand, ModelReading } from '@core/commands/ai';
import type { ProjectStore } from '../store';

/** What a person or an agent gives to bring a model in: files of this computer, and what the model is. */
export interface ModelInput {
  /** Left out, it is made from the name. */
  id?: string;
  name?: string;
  task?: AiTask;
  description?: string;
  license?: string;
  /** Files of this computer; each keeps its own name inside the model unless `as` says another. */
  files?: { from: string; as?: string }[];
  /** A folder of this computer: every file in it, paths kept. */
  folder?: string;
  runsOn?: string | null;
}

/** What the window is told of the models' files: where they are, and which the disk does not have. */
export interface ModelsState {
  folder: string;
  missing: Record<string, string[]>;
}

const CONFIG = 'config.json';
const MAX_CONFIG = 1024 * 1024;

/** A file read a piece at a time (core/ai/inspect.ts); `close` when done. */
function fileSource(path: string): ByteSource & { close(): void } {
  const fd = openSync(path, 'r');
  return {
    size: statSync(path).size,
    read(offset, length) {
      const out = Buffer.allocUnsafe(length);
      return out.subarray(0, readSync(fd, out, 0, length, offset));
    },
    close: () => closeSync(fd),
  };
}

const sha256 = (path: string): Promise<string> =>
  new Promise((done, fail) => {
    const hash = createHash('sha256');
    createReadStream(path).on('data', (chunk) => hash.update(chunk)).on('end', () => done(hash.digest('hex'))).on('error', fail);
  });

function tidy(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory()) tidy(join(dir, entry.name));
  if (!readdirSync(dir).length) rmdirSync(dir);
}

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
const titled = (stem: string): string => { const words = stem.replace(/[_-]+/g, ' ').trim(); return words ? words[0]!.toUpperCase() + words.slice(1) : 'Model'; };

/**
 * The files of the robot's AI models (brief 220): brings a model into the project's `ai/models/<id>/` folder,
 * reads what its file says of itself, and records it in the project. The only code that touches those files.
 */
export class ModelService {
  constructor(private store: ProjectStore) {}

  dir(id: string): string {
    return join(this.store.folderPath, ...modelFolder(id).split('/'));
  }

  state(): ModelsState {
    const missing: Record<string, string[]> = {};
    for (const model of projectModels(this.store.project)) {
      const gone = model.files.filter((f) => !existsSync(join(this.dir(model.id), f.path))).map((f) => f.path);
      if (gone.length) missing[model.id] = gone;
    }
    return { folder: join(this.store.folderPath, AI_FOLDER, 'models'), missing };
  }

  /** The models as an agent is told of them. */
  list(): Record<string, unknown>[] {
    const { missing } = this.state();
    const part = (id?: string) => this.store.project.parts.find((p) => p.id === id);
    return projectModels(this.store.project).map((m) => ({
      id: m.id,
      name: m.name,
      task: m.task,
      ...(m.description ? { description: m.description } : {}),
      format: m.format,
      from: originText(m.origin),
      ...(m.license ? { license: m.license } : {}),
      folder: this.dir(m.id),
      file: m.main,
      files: m.files.map((f) => ({ path: f.path, size: bytesText(f.bytes) })),
      size: bytesText(modelBytes(m)),
      ...(m.inputs ? { inputs: m.inputs.map(tensorText) } : {}),
      ...(m.outputs ? { outputs: m.outputs.map(tensorText) } : {}),
      ...(m.parameters !== undefined ? { parameters: parametersText(m.parameters) } : {}),
      ...(m.precision ? { precision: m.precision } : {}),
      ...(m.architecture ? { architecture: m.architecture } : {}),
      ...(m.producer ? { producer: m.producer } : {}),
      ...(m.runsOn ? { runsOn: m.runsOn, runsOnName: part(m.runsOn)?.name } : { runsOn: null }),
      ...(m.needs ? { needs: m.needs } : {}),
      ...(m.wiring ? { wiring: { readFrom: m.wiring.file, ...(m.wiring.writer ? { writtenBy: m.wiring.writer } : {}), says: wiringText(m.wiring), joints: wiredJoints(m.wiring) } } : {}),
      ...(m.trial ? { triedHere: triedHereText(m) } : {}),
      ...(m.missing ? { weightsNotAmongItsFiles: m.missing } : {}),
      ...(missing[m.id] ? { notOnDisk: missing[m.id] } : {}),
      ...(m.notes ? { notes: m.notes } : {}),
    }));
  }

  private local(path: unknown, what: string): string {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new Error(`${what} must be an absolute path on this computer.`);
    if (!existsSync(path)) throw new Error(`${what} was not found: ${path}`);
    return path;
  }

  /** The files an input brings, by their path inside the model. */
  private gather(input: ModelInput): Map<string, string> {
    const out = new Map<string, string>();
    const take = (name: string, from: string) => {
      out.set(modelFileName(name), from);
      if (out.size > MAX_AI_MODEL_FILES) throw new Error(`A model has at most ${MAX_AI_MODEL_FILES} files: give its weights and what is needed to load them, not a whole training folder.`);
    };
    if (input.folder !== undefined) {
      const root = this.local(input.folder, 'folder');
      if (!statSync(root).isDirectory()) throw new Error(`folder is not a folder: ${root}`);
      const walk = (under: string) => {
        for (const entry of readdirSync(join(root, under), { withFileTypes: true })) {
          if (entry.name.startsWith('.')) continue;
          if (entry.isDirectory()) walk(`${under}${entry.name}/`);
          else if (entry.isFile()) take(`${under}${entry.name}`, join(root, under, entry.name));
        }
      };
      walk('');
    }
    for (const file of input.files ?? []) {
      const from = this.local(file?.from, 'from');
      if (!statSync(from).isFile()) throw new Error(`from is not a file: ${from}`);
      take(file.as ?? basename(from), from);
    }
    return out;
  }

  /** What the model's files say: read from where each file is now. */
  private reading(where: Map<string, string>, main: { path: string; format: AiModel['format'] }): { reading: ModelReading; architecture?: string } {
    const source = fileSource(where.get(main.path)!);
    let read;
    try {
      read = inspectModel(main.format, source);
    } finally {
      source.close();
    }
    const { external, nodes: _nodes, ...reading } = read ?? {};
    // An ONNX model may keep its weights beside itself: those files have to be among the model's.
    const missing = (external ?? []).filter((file) => !where.has(join(dirname(main.path), file).replace(/\\/g, '/').replace(/^\.\//, '')));
    const config = where.get(CONFIG);
    let architecture: string | undefined;
    if (config && statSync(config).size <= MAX_CONFIG) {
      try {
        architecture = architectureOf(JSON.parse(readFileSync(config, 'utf8')));
      } catch {
        // A configuration that is not JSON says nothing.
      }
    }
    return { reading: { ...reading, ...(missing.length ? { missing } : {}) }, ...(architecture ? { architecture } : {}) };
  }

  /** Review a local source before copying its files into the project. */
  preview(input: ModelInput) {
    const where = this.gather(input);
    const files = [...where].map(([path, from]) => ({ path, bytes: statSync(from).size }));
    const main = mainFile(files);
    if (!main) throw new Error('Choose a file or a folder that contains the model.');
    const { reading } = this.reading(where, main);
    return {
      name: titled(basename(main.path).replace(/\.[^.]+$/, '')),
      format: main.format,
      main: main.path,
      files,
      ...(reading.missing?.length ? { missing: reading.missing } : {}),
    };
  }

  /** A policy's wiring, from the description its exporter wrote beside its file; nothing when no file of the model is one. */
  private wiring(where: Map<string, string>, main: string): PolicyWiring | undefined {
    for (const [path, at] of where) {
      if (!/\.ya?ml$/i.test(path) || statSync(at).size > MAX_CONFIG) continue;
      try {
        return wiringFromLeapp(readFileSync(at, 'utf8'), path, main);
      } catch {
        // Another YAML of the folder (a training configuration, a tokenizer's): it says nothing of this model's wiring.
      }
    }
    return undefined;
  }

  /** The command that records a model whose files are (or will be) these, read from where they are now. */
  private compose(id: string, meta: Omit<ModelInput, 'id' | 'files' | 'folder'> & { origin?: ModelOrigin; addedAt?: string }, where: Map<string, string>, hashes: Map<string, string> = new Map()): AiCommand {
    const kept = new Map(this.store.project.aiModels?.find((m) => m.id === id)?.files.map((f) => [f.path, f]) ?? []);
    const files: AiModelFile[] = [...where.entries()].map(([path, at]) => {
      const sha = hashes.get(path) ?? (kept.get(path) && resolve(at) === resolve(join(this.dir(id), path)) ? kept.get(path)!.sha256 : undefined);
      return { path, bytes: statSync(at).size, ...(sha ? { sha256: sha } : {}) };
    });
    const main = mainFile(files);
    if (!main) throw new Error('A model needs at least one file.');
    const { reading, architecture } = this.reading(where, main);
    return { type: 'ai.model.set', id, ...meta, files, main: main.path, format: main.format, reading, architecture: architecture ?? null, wiring: this.wiring(where, main.path) ?? null };
  }

  /**
   * Brings files of this computer into the project as a model — a new one, or more files for one that is there.
   * Everything is checked as the project would take it before a single file is copied.
   */
  async add(input: ModelInput, origin: string, provenance?: ModelOrigin): Promise<Record<string, unknown>> {
    const projectDir = this.store.folderPath;
    const incoming = this.gather(input);
    if (!incoming.size) throw new Error('Give the model its files: "files" (each with "from", the path of a file on this computer) or "folder".');
    const first = mainFile([...incoming.keys()].map((path) => ({ path, bytes: statSync(incoming.get(path)!).size })))!;
    const stem = basename(first.path).replace(/\.[^.]+$/, '');
    const existing = input.id !== undefined ? this.store.project.aiModels?.find((m) => m.id === input.id) : undefined;
    const name = input.name ?? existing?.name ?? titled(stem);
    let id = input.id ?? (slug(name) || 'model');
    if (!AI_MODEL_ID.test(id)) throw new Error(AI_MODEL_ID_RULE);
    // A model named like one that is there is another model, unless its id was given.
    if (input.id === undefined) for (let n = 2; this.store.project.aiModels?.some((m) => m.id === id); n++) id = `${slug(name).slice(0, 36)}-${n}`;

    const dir = this.dir(id);
    const where = new Map<string, string>([...(existing?.files ?? []).filter((f) => existsSync(join(dir, f.path))).map((f): [string, string] => [f.path, join(dir, f.path)]), ...incoming]);
    const { id: _id, files: _files, folder: _folder, ...meta } = input;
    const given = { ...meta, name, ...(existing ? {} : { task: input.task ?? 'other', origin: provenance ?? { kind: 'file' as const, name: basename(first.path) }, addedAt: new Date().toISOString() }) };
    // Checked as the project would take it, before a single file is written.
    applyCommand(this.store.project, this.compose(id, given, where), this.store.libraryLookup);

    const hashes = new Map<string, string>();
    for (const [file, from] of incoming) {
      const target = join(dir, file);
      if (resolve(from) !== resolve(target)) {
        mkdirSync(dirname(target), { recursive: true });
        await copyFile(from, `${target}.tmp`);
        renameSync(`${target}.tmp`, target);
      }
      hashes.set(file, await sha256(target));
    }
    if (this.store.folderPath !== projectDir) throw new Error('The project changed while the model was being added.');
    const placed = new Map([...where.keys()].map((path): [string, string] => [path, join(dir, path)]));
    return { ...this.store.dispatch(this.compose(id, given, placed, hashes), origin), folder: dir, added: [...incoming.keys()] };
  }

  /** Records a model whose files are already in its folder (a download's): reads them and writes it into the project. */
  async adopt(id: string, meta: { name: string; task?: AiTask; description?: string; license?: string; origin: ModelOrigin; runsOn?: string | null }, files: string[], hashes: Map<string, string>, origin: string): Promise<Record<string, unknown>> {
    const dir = this.dir(id);
    const existing = this.store.project.aiModels?.find((m) => m.id === id);
    const all = [...new Set([...(existing?.files.map((f) => f.path) ?? []), ...files])].filter((path) => existsSync(join(dir, path)));
    const where = new Map(all.map((path): [string, string] => [path, join(dir, path)]));
    const given = { ...meta, ...(existing ? {} : { task: meta.task ?? 'other', addedAt: new Date().toISOString() }) };
    return { ...this.store.dispatch(this.compose(id, given, where, hashes), origin), folder: dir, added: files };
  }

  /** Reads a model's files again as they are on disk now: after one was replaced by hand. */
  reread(ref: string, origin: string): Record<string, unknown> {
    const model = aiModelOf(this.store.project, ref);
    const dir = this.dir(model.id);
    const where = new Map(model.files.filter((f) => existsSync(join(dir, f.path))).map((f): [string, string] => [f.path, join(dir, f.path)]));
    if (!where.size) throw new Error(`None of the files of ${model.name} are on this computer (${dir}).`);
    return this.store.dispatch(this.compose(model.id, {}, where), origin);
  }

  /** Takes a model out of the project. Its files stay in the project folder (Undo brings it back whole) unless `deleteFiles`. */
  remove(ref: string, deleteFiles: boolean, origin: string): Record<string, unknown> {
    const model = aiModelOf(this.store.project, ref);
    const dir = this.dir(model.id);
    const result = this.store.dispatch({ type: 'ai.model.remove', id: model.id }, origin);
    if (deleteFiles) {
      for (const file of model.files) rmSync(join(dir, file.path), { force: true });
      tidy(dir);
    }
    return { ...result, folder: dir, filesOnDisk: deleteFiles ? 'deleted' : 'kept: Undo brings the model back with them' };
  }

  /** The folder of a model, when it is on disk: what the window may open. */
  folderOf(ref: string): string {
    const dir = this.dir(aiModelOf(this.store.project, ref).id);
    if (!existsSync(dir)) throw new Error('This model has no files on this computer.');
    return dir;
  }

  /** The files that go with a controller's code when it is run or deployed: those of the models that run on it. */
  deployFiles(partId: string): { from: string; to: string }[] {
    return projectModels(this.store.project)
      .filter((m) => m.runsOn === partId)
      .flatMap((m) => m.files.map((f) => ({ from: join(this.dir(m.id), f.path), to: deployedPath(m.id, f.path) })))
      .filter((f) => existsSync(f.from));
  }
}
