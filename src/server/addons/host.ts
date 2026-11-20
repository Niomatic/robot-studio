import type { RobotBrief } from '@core/ai/robotBrief';
import type { FoundPrinter } from '@core/discovery';
import type { PrinterLink } from '@core/printerLink';
import type { SlicerEngine } from '../slicer/program';

/**
 * The host contract (ADDON_HOST; version 1 knew printer links, version 2 also slicers, version 3 also trainers, version 4 also
 * learning tasks a trainer writes from the robot): everything an add-on's
 * code may ask of the studio, and everything the studio asks of it. An add-on is one ES module that exports `activate(host)`; in it, it hands the studio a
 * driver for each thing its manifest says it provides. It gets nothing else: no project, no file of the person's,
 * no key but the one of the printer a file is being sent to. Add to this file — never change what is here — and
 * raise ADDON_HOST when an add-on has to be able to tell.
 */

/** One file to hand to a printer. */
export interface LinkSendJob {
  link: PrinterLink;
  /** What the person entered for this printer, where its link asks for a key. */
  key?: string;
  /** The printer's name, for what is said of it. */
  printer: string;
  /** The file's name: "tibia.gcode". */
  name: string;
  /** The G-code. */
  data: Uint8Array;
  /** Also tell the printer to print it. */
  start: boolean;
  /** What the file was sliced as. */
  slice: LinkSlice;
  signal: AbortSignal;
}

export interface LinkSlice {
  /** The part's material. */
  material?: string;
  /** Sliced with a generic profile, not the maker's own. */
  generic?: boolean;
  slicer?: string;
  /** The bed plate the file is for, where the slicer names one. */
  plate?: string;
}

/** A kind of printer link, as an add-on drives it. Its `kind` is one its manifest declares. */
export interface PrinterLinkDriver {
  kind: string;
  /** Hands the file over. Resolves with the file's name as the printer has it, and what the person has to know of it; rejects with why not. */
  send(job: LinkSendJob): Promise<{ file: string; note?: string }>;
  /** The printers of this kind on the local network, looked for during `waitMs`. */
  find?(waitMs: number): Promise<FoundPrinter[]>;
  /** One sentence on how a send would go, for the question the person is asked before an agent's send. */
  says?(link: PrinterLink, about: { start: boolean; slice: LinkSlice }): string | undefined;
}

/**
 * A slicer, as an add-on drives it (host contract 2). Its `id` is one its manifest declares. The studio finds the
 * slicer's program — or installs the pinned release the manifest names, after the person's yes — and asks the
 * driver what it is and to open it; the driver starts the program itself.
 */
export interface SlicerDriver {
  id: string;
  /** The version the program at `exe` says it is; undefined when it is not this slicer's program. `tmp` is a folder to write into. */
  version(exe: string, tmp: string): Promise<string | undefined>;
  /** The program, ready to be asked for its profiles and to slice. `work` is a folder of the studio's it may keep its own files in. */
  open(program: { exe: string; version: string }, work: string): SlicerEngine;
}

/** One program of a training run: the studio starts it, keeps what it prints, and can end it with everything it started. */
export interface TrainStep {
  /** What it is, for the person: "Training", "Exporting the policy". */
  label: string;
  program: string;
  args: string[];
  cwd: string;
  /** Laid over the studio's own environment. */
  env?: Record<string, string>;
}

/** What a line a program printed says of the run: how far it is (a step of the trainer's own counting, of how many) and its metrics at that step. */
export interface TrainEvent {
  step?: number;
  of?: number;
  metrics?: Record<string, number>;
}

/** What a run made: a folder of this computer the studio brings in as a model with everything in it, or one file (`file`). */
export interface TrainResult {
  model?: { folder?: string; file?: string; name?: string; task?: string };
  note?: string;
}

/**
 * A learning task of the project, as a run of it is handed it (host contract 4): the folder its add-on's code was written
 * into, and the robot the studio wrote there for it (`robot/<brief.file>.urdf` and `robot/meshes/`). The studio writes the
 * robot again whenever the design changed and leaves nothing else in `robot/` (the trainer's own conversion goes there).
 */
export interface ProjectTask {
  id: string;
  name: string;
  kind: string;
  options: Record<string, string | number>;
  folder: string;
  robot: string;
  /** The URDF's file stem: robot/<file>.urdf. */
  file: string;
  /** The trainer's own name for it, as its add-on said when it wrote it. */
  trainerName: string;
}

export interface TrainJob {
  /** The recipe, checked against the fields the manifest declares. */
  recipe: Record<string, string | number>;
  /** The learning task of the project a field of the recipe names (host contract 4), resolved by the studio. */
  task?: ProjectTask;
  /** The run's own folder in the project (it exists): what the trainer is to leave for the studio goes there. */
  dir: string;
  /** The studio's folder of programs on this computer. */
  toolsDir: string;
  name: string;
}

/** One run, as its trainer sees it. The studio asks for a program, runs it to its end, and asks for the next. */
export interface TrainerRun {
  /** The next program of the run — the first, then one after each that ended with 0 — or undefined when there is none left. */
  next(): Promise<TrainStep | undefined> | TrainStep | undefined;
  /** A line a program printed (colour codes taken out). */
  read?(line: string): TrainEvent | undefined;
  /** Asked once every program ended well. */
  result(): Promise<TrainResult> | TrainResult;
}

/**
 * A trainer of AI models, as an add-on drives it (host contract 3). Its `id` is one its manifest declares. The
 * add-on starts nothing itself: it names the programs of a run, and the studio runs them — so a run is logged,
 * followed and stopped the same way whatever trains.
 */
/** What a trainer is asked to write a learning task from (host contract 4). */
export interface TaskWriteJob {
  /** A kind its manifest declares, and the options checked against that kind's fields. */
  kind: string;
  options: Record<string, string | number>;
  /** The robot, neutrally: every name in it is a name of the URDF the studio writes beside the task. */
  robot: RobotBrief;
  /** The task's id (a folder name: lowercase, digits, "-") and its name. */
  id: string;
  name: string;
}

/** A learning task as a trainer wrote it: its files as text by their path in the task's folder, its own name for it, a note. */
export interface WrittenTask {
  files: Record<string, string>;
  trainerName: string;
  note?: string;
}

export interface TrainerDriver {
  id: string;
  /** Writes a learning task from the robot (host contract 4): needed when its manifest declares kinds of task. Writes nothing to disk itself. */
  write?(job: TaskWriteJob): WrittenTask | Promise<WrittenTask>;
  /** Whether this computer can train with it now: what it found, or what is missing and what to do about it. */
  ready(where: { toolsDir: string }): Promise<{ ready: boolean; version?: string; problem?: string }>;
  open(job: TrainJob): TrainerRun | Promise<TrainerRun>;
}

export interface AddonHost {
  /** The host contract's version: ADDON_HOST. */
  version: number;
  /** Gives the studio the driver of a kind of printer link the manifest declares. */
  printerLink(driver: PrinterLinkDriver): void;
  /** Gives the studio the driver of a slicer the manifest declares (since version 2). */
  slicer(driver: SlicerDriver): void;
  /** Gives the studio the driver of a trainer the manifest declares (since version 3). */
  trainer(driver: TrainerDriver): void;
}
