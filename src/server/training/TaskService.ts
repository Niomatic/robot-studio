import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { robotBrief, type RobotBrief } from '@core/ai/robotBrief';
import { MAX_TASKS, MAX_TASK_BYTES, MAX_TASK_FILES, MAX_TASK_FILE_BYTES, TASK_ROBOT, checkedTask, designHash, taskFilePath, taskFolder, taskIdFor, taskRequest, taskWords, type LearningTask, type TaskFile, type TaskFreshness } from '@core/ai/tasks';
import { atRest } from '@core/drive';
import { buildRobotModel, type RobotModel } from '@core/robotModel';
import type { ModuleLookup, Project } from '@core/types';
import { writeUrdf } from '@core/urdf';
import type { ProjectTask, TrainerDriver } from '../addons/host';
import type { ProjectStore } from '../store';

/** The robot description of a project as a simulator needs it, with the parts' looks: what the URDF beside a task is written from. */
export type Describe = (project: Project, lookup: ModuleLookup) => Promise<RobotModel>;

/** The brief of a robot at rest: its drivers' families by the module of each driving part. */
const briefOf = (rest: Project, model: RobotModel): RobotBrief => robotBrief(model, (id) => rest.parts.find((p) => p.id === id)?.moduleId);

/** What is beside a task's robot: the design it was written from. */
const MADE_FROM = 'made-from.json';
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/** A task as the window and agents are told of it: its record, how it stands against the design, and the files changed since they were written. */
export interface TaskState {
  task: LearningTask;
  fresh: TaskFreshness;
  /** The files that differ from what the trainer wrote (or were written by hand), and those that are not on disk. */
  edited: string[];
  missing: string[];
}

/**
 * Learning tasks made from the robot (brief 220, package AI5). Robot Studio does not write a task's code: the trainer's
 * add-on does (TrainerDriver.write), from a neutral brief of the robot (core/ai/robotBrief.ts). This asks it, checks what
 * it gave, writes the files into the task's folder and records the task; reads and writes one file of it for an agent
 * that edits a task as code; writes the robot beside it (URDF and meshes) whenever the design changed; writes a task
 * again without losing what somebody edited. The only code that touches a task's files.
 *
 * Events: "change" (a task was made, written again, edited or removed).
 */
export class TaskService extends EventEmitter {
  constructor(
    private readonly store: ProjectStore,
    private readonly describe: Describe,
    private readonly drivers: () => TrainerDriver[],
  ) {
    super();
  }

  dir(id: string): string {
    return join(this.store.folderPath, ...taskFolder(id).split('/'));
  }

  of(id: string): LearningTask {
    const task = this.store.project.aiTasks?.find((t) => t.id === id || t.name.toLowerCase() === String(id).toLowerCase());
    if (!task) throw new Error(`There is no learning task "${id}".${this.store.project.aiTasks?.length ? ` The tasks: ${this.store.project.aiTasks.map((t) => t.id).join(', ')}.` : ' Make one with generate_learning_task.'}`);
    return task;
  }

  /** The trainer a task was written for, by its id or name. */
  trainerOf(id: string): string {
    return this.of(id).trainer;
  }

  /**
   * What a run of a task will run, in a sentence for whoever is asked to allow it: its code is Python in the project,
   * which an agent may have written or changed.
   */
  runs(id: string): string {
    const { task, edited } = this.state(this.of(id));
    const by = edited.length ? ` ${edited.length} of its ${task.files.length} files ${edited.length === 1 ? 'was' : 'were'} written or changed since its trainer wrote it: ${edited.slice(0, 6).join(', ')}${edited.length > 6 ? ' …' : ''}.` : ' Its files are as its trainer wrote them.';
    return `It runs the code of the learning task "${task.name}" — Python in the project's ${taskFolder(task.id)}/ — on this computer.${by}`;
  }

  /** The design at rest, its hash, and the details the task code uses, without building kernel meshes. */
  private current(): { hash: string; names: () => string } {
    const { project, lookup } = this.store;
    const rest = atRest(project, lookup);
    let names: string | undefined;
    return { hash: designHash(rest, lookup), names: () => (names ??= briefOf(rest, buildRobotModel(rest, lookup)).names) };
  }

  /** Every task of the project with how it stands. */
  states(): TaskState[] {
    if (!this.store.project.aiTasks?.length) return [];
    const now = this.current();
    return (this.store.project.aiTasks ?? []).map((task) => this.state(task, now));
  }

  state(task: LearningTask, now = this.current()): TaskState {
    const fresh: TaskFreshness = task.madeFrom.hash === now.hash ? 'fresh' : now.names() === task.madeFrom.names ? 'robot' : 'names';
    const edited: string[] = [];
    const missing: string[] = [];
    for (const file of task.files) {
      const path = join(this.dir(task.id), ...file.path.split('/'));
      if (!existsSync(path)) missing.push(file.path);
      else if (!file.generated || sha256(readFileSync(path, 'utf8')) !== file.generated) edited.push(file.path);
    }
    return { task, fresh, edited, missing };
  }

  /** The robot as a trainer is told of it, at rest, and the description it was made from. */
  async brief(): Promise<{ brief: RobotBrief; model: RobotModel; hash: string }> {
    const { project, lookup } = this.store;
    const rest = atRest(project, lookup);
    const hash = designHash(rest, lookup);
    const model = await this.describe(rest, lookup);
    return { brief: briefOf(rest, model), model, hash };
  }

  private driverOf(trainer: string): TrainerDriver & Required<Pick<TrainerDriver, 'write'>> {
    const driver = this.drivers().find((d) => d.id === trainer);
    if (!driver) throw new Error(`The trainer "${trainer}" is not running: its add-on did not load (Settings → Add-ons).`);
    if (typeof driver.write !== 'function') throw new Error(`The trainer "${trainer}" writes no learning task.`);
    return driver as TrainerDriver & Required<Pick<TrainerDriver, 'write'>>;
  }

  /** A task awaited from an add-on or a robot description still belongs to its original project. */
  private checkAfterAwait(): () => void {
    const project = this.store.project.id;
    const folder = this.store.folderPath;
    return () => {
      if (this.store.project.id !== project || this.store.folderPath !== folder) throw new Error('The open project changed while preparing the learning task. Review the task again.');
    };
  }

  /** What a trainer gave, checked: paths inside the task, text of a size worth reading, its own name for the task. Nothing is written yet. */
  private static checked(written: unknown): { files: Record<string, string>; trainerName: string; note?: string } {
    const out = (written ?? {}) as { files?: unknown; trainerName?: unknown; note?: unknown };
    if (!out.files || typeof out.files !== 'object' || Array.isArray(out.files)) throw new Error('The trainer wrote no files for the task.');
    const entries = Object.entries(out.files as Record<string, unknown>);
    if (!entries.length || entries.length > MAX_TASK_FILES) throw new Error(`The trainer wrote ${entries.length} files: a task holds 1 to ${MAX_TASK_FILES}.`);
    const files: Record<string, string> = {};
    let total = 0;
    for (const [raw, text] of entries) {
      const path = taskFilePath(raw);
      if (typeof text !== 'string') throw new Error(`The trainer gave "${path}" as something that is not text.`);
      const bytes = Buffer.byteLength(text, 'utf8');
      if (bytes > MAX_TASK_FILE_BYTES) throw new Error(`The trainer wrote "${path}" of ${bytes} bytes: a file of a task is at most ${MAX_TASK_FILE_BYTES}.`);
      total += bytes;
      files[path] = text;
    }
    if (total > MAX_TASK_BYTES) throw new Error(`The trainer wrote ${total} bytes: a task is at most ${MAX_TASK_BYTES}.`);
    const trainerName = typeof out.trainerName === 'string' ? out.trainerName.trim() : '';
    if (!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,119}$/.test(trainerName)) throw new Error('The trainer gave no name of its own for the task.');
    return { files, trainerName, ...(typeof out.note === 'string' && out.note.trim() ? { note: out.note.trim().slice(0, 600) } : {}) };
  }

  /** Writes one file of a task: whole, then put in its place. */
  private put(id: string, path: string, text: string): void {
    const file = join(this.dir(id), ...path.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, text, 'utf8');
    renameSync(`${file}.tmp`, file);
  }

  /**
   * Makes a learning task from the robot: the trainer's add-on writes it from the brief; its files go into ai/tasks/<id>/,
   * the robot (URDF and meshes) beside them, and the task is recorded.
   */
  async generate(raw: { trainer?: unknown; kind?: unknown; name?: unknown; options?: unknown }, origin: string): Promise<Record<string, unknown>> {
    const checkProject = this.checkAfterAwait();
    const { spec, kind, options } = taskRequest(String(raw?.trainer ?? ''), String(raw?.kind ?? ''), raw?.options);
    const driver = this.driverOf(spec.id);
    const name = (typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ').slice(0, 80) : '') || `${this.store.project.name} ${kind.id}`.slice(0, 80);
    // Refused before a file is written: a folder left behind would keep its id taken.
    if ((this.store.project.aiTasks ?? []).length >= MAX_TASKS) throw new Error(`A project keeps ${MAX_TASKS} learning tasks: remove one first.`);
    if ((this.store.project.aiTasks ?? []).some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new Error(`A learning task is already called "${name}": give another name, or write that one again (regenerate_learning_task).`);
    // A task's folder is never written over: one a removed task left on this computer keeps its id taken.
    const tasksDir = dirname(this.dir('x'));
    const left = existsSync(tasksDir) ? readdirSync(tasksDir) : [];
    const id = taskIdFor(name, [...(this.store.project.aiTasks ?? []).map((t) => t.id), ...left]);
    const { brief, model, hash } = await this.brief();
    checkProject();
    if (!brief.joints.length) throw new Error('The robot has no joint: a policy has nothing to move. Give it joints (set_joint) first.');
    const written = TaskService.checked(await driver.write({ kind: kind.id, options, robot: brief, id, name }));
    checkProject();
    for (const [path, text] of Object.entries(written.files)) this.put(id, path, text);
    this.writeRobot(id, model, hash);
    const task = checkedTask({
      id,
      name,
      trainer: spec.id,
      kind: kind.id,
      options,
      files: Object.entries(written.files).map(([path, text]): TaskFile => ({ path, generated: sha256(text) })),
      madeFrom: { hash, names: brief.names, robot: this.store.project.name, at: new Date().toISOString() },
      trainerName: written.trainerName,
      ...(written.note ? { note: written.note } : {}),
    });
    this.store.dispatch({ type: 'ai.task.set', task }, origin);
    this.emit('change');
    return { ...taskWords(task, { fresh: 'fresh' }), robotFolder: `${taskFolder(id)}/${TASK_ROBOT}`, links: brief.links.length, joints: brief.joints.length, feet: brief.feet };
  }

  /**
   * Writes a task again from the robot as it is now, with its options or new ones. A file somebody changed since the
   * trainer wrote it is kept unless `force`; a file the trainer no longer writes stays when somebody changed or wrote it, else goes.
   */
  async regenerate(id: string, raw: { options?: unknown; force?: boolean }, origin: string): Promise<Record<string, unknown>> {
    const checkProject = this.checkAfterAwait();
    const task = this.of(id);
    const { kind, options } = taskRequest(task.trainer, task.kind, raw?.options ?? task.options);
    const driver = this.driverOf(task.trainer);
    const { brief, model, hash } = await this.brief();
    checkProject();
    const written = TaskService.checked(await driver.write({ kind: kind.id, options, robot: brief, id: task.id, name: task.name }));
    checkProject();
    const { edited } = this.state(task);
    const kept: string[] = [];
    const files: TaskFile[] = [];
    for (const [path, text] of Object.entries(written.files)) {
      if (edited.includes(path) && !raw?.force) {
        kept.push(path);
        files.push(task.files.find((f) => f.path === path) ?? { path, generated: '' });
        continue;
      }
      this.put(task.id, path, text);
      files.push({ path, generated: sha256(text) });
    }
    for (const file of task.files) {
      if (written.files[file.path] !== undefined) continue;
      // One the trainer no longer writes: kept when somebody changed or wrote it (force is for the trainer's own files).
      if (edited.includes(file.path)) {
        kept.push(file.path);
        files.push(file);
      } else rmSync(join(this.dir(task.id), ...file.path.split('/')), { force: true });
    }
    this.writeRobot(task.id, model, hash);
    const next = checkedTask({ ...task, options, files, madeFrom: { hash, names: brief.names, robot: this.store.project.name, at: new Date().toISOString() }, trainerName: written.trainerName, ...(written.note ? { note: written.note } : {}) });
    this.store.dispatch({ type: 'ai.task.set', task: next }, origin);
    this.emit('change');
    return { ...taskWords(next, { fresh: 'fresh', edited: kept }), ...(kept.length ? { kept: `${kept.join(', ')} ${kept.length === 1 ? 'was' : 'were'} changed since the trainer wrote ${kept.length === 1 ? 'it' : 'them'}, and kept: force writes over them.` } : {}) };
  }

  /** The text of one file of a task. */
  read(id: string, raw: unknown): { task: string; path: string; text: string; edited: boolean } {
    const task = this.of(id);
    const path = taskFilePath(raw);
    const file = join(this.dir(task.id), ...path.split('/'));
    if (!existsSync(file)) throw new Error(`"${path}" is not a file of ${task.name}. Its files: ${task.files.map((f) => f.path).join(', ')}.`);
    const text = readFileSync(file, 'utf8');
    const kept = task.files.find((f) => f.path === path);
    return { task: task.id, path, text, edited: !kept?.generated || sha256(text) !== kept.generated };
  }

  /** Writes one file of a task (an agent edits a task as code): text only, checked before anything is written. A new file joins the task. */
  write(id: string, raw: unknown, text: unknown, origin: string): Record<string, unknown> {
    const task = this.of(id);
    const path = taskFilePath(raw);
    if (typeof text !== 'string') throw new Error('A task\'s file is text.');
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > MAX_TASK_FILE_BYTES) throw new Error(`That is ${bytes} bytes: a file of a task is at most ${MAX_TASK_FILE_BYTES}.`);
    const known = task.files.find((f) => f.path.toLowerCase() === path.toLowerCase());
    if (!known && task.files.length >= MAX_TASK_FILES) throw new Error(`A task holds at most ${MAX_TASK_FILES} files.`);
    const others = task.files.filter((f) => f !== known).reduce((sum, f) => {
      const file = join(this.dir(task.id), ...f.path.split('/'));
      return sum + (existsSync(file) ? statSync(file).size : 0);
    }, 0);
    if (others + bytes > MAX_TASK_BYTES) throw new Error(`A task is at most ${MAX_TASK_BYTES} bytes.`);
    this.put(task.id, known?.path ?? path, text);
    if (!known) this.store.dispatch({ type: 'ai.task.set', task: checkedTask({ ...task, files: [...task.files, { path, generated: '' }] }) }, origin);
    this.emit('change');
    return { task: task.id, path: known?.path ?? path, bytes, ...(known ? {} : { added: true }) };
  }

  /** Writes the robot beside a task: the URDF and its meshes, from the description at rest. What was in robot/ before goes (the trainer converts it again). */
  private writeRobot(id: string, model: RobotModel, hash: string): void {
    const robot = join(this.dir(id), TASK_ROBOT);
    rmSync(robot, { recursive: true, force: true });
    const urdf = writeUrdf(model);
    for (const [path, bytes] of Object.entries({ 'robot.urdf': Buffer.from(urdf.urdf, 'utf8'), ...urdf.files })) {
      const file = join(robot, ...path.split('/'));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
    writeFileSync(join(robot, MADE_FROM), `${JSON.stringify({ hash, at: new Date().toISOString(), notes: urdf.notes }, null, 2)}\n`);
  }

  /**
   * A task ready to be trained (TrainingService): its robot written again when it is missing or the design changed — a
   * task whose links, joints or actuator configuration changed must be generated again.
   */
  async prepare(id: string): Promise<ProjectTask> {
    const checkProject = this.checkAfterAwait();
    const task = this.of(id);
    const { missing } = this.state(task);
    if (missing.length) throw new Error(`${task.name} is missing ${missing.join(', ')} on this computer: write it again (regenerate_learning_task).`);
    const dir = this.dir(task.id);
    const robot = join(dir, TASK_ROBOT);
    let made = '';
    try {
      made = String(JSON.parse(readFileSync(join(robot, MADE_FROM), 'utf8')).hash ?? '');
    } catch {
      /* never written, or written by hand */
    }
    const { project, lookup } = this.store;
    const hash = designHash(atRest(project, lookup), lookup);
    if (made !== hash || !existsSync(join(robot, 'robot.urdf'))) {
      const { brief, model } = await this.brief();
      checkProject();
      if (brief.names !== task.madeFrom.names) throw new Error(`The robot's links, joints or actuator models changed since ${task.name} was written. Write the task again before training it (regenerate_learning_task, or "Write it again" in the AI place).`);
      this.writeRobot(task.id, model, hash);
    }
    return { id: task.id, name: task.name, kind: task.kind, options: task.options, folder: dir, robot, file: 'robot', trainerName: task.trainerName };
  }

  /** Takes a task's record out of the project; with `files`, its folder on this computer too. */
  remove(id: string, origin: string, files = false): Record<string, unknown> {
    const task = this.of(id);
    const result = this.store.dispatch({ type: 'ai.task.remove', id: task.id }, origin);
    if (files) {
      const dir = resolve(this.dir(task.id));
      // Only ever a folder under the project's ai/tasks/.
      if (dir.startsWith(resolve(this.store.folderPath) + sep)) rmSync(dir, { recursive: true, force: true });
    }
    this.emit('change');
    return { ...result, folder: files ? 'deleted' : `${taskFolder(task.id)} is left on this computer` };
  }
}
