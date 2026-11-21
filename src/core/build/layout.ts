import { extensionPath } from '../extensions';
import type { BoardPlan } from './boards';
import { MAKE_FORMATS, slug } from './make';
import { controllersOf, type BuildPlan, type BuildStepId } from './plan';
import type { ProgramItem } from './program';

/**
 * The build folder: one folder per step, numbered in the order they are done, every file
 * named after what it is. The window draws this tree and the export writes exactly it.
 *
 *   <robot>-build/
 *     README.txt, build.json
 *     1-buy/shopping-list.pdf, shopping-list.csv
 *     2-make/<shop>/<part>_x<qty>.stl|3mf|step|dxf|svg, …-drawing.pdf|dxf, bench-work.txt
 *     2-make/boards/<board>/fabrication/<robot>-<board>-gerbers.zip, gerbers/…, ODB++, IPC-2581, IPC-D-356 (with KiCad)
 *                          /assembly/bom.csv, positions.csv, assembly-guide.html
 *                          /test/bring-up.txt
 *                          /<board>.kicad_pcb, <board>-kicad.zip
 *     3-program/<id>-<board>/HOW-TO.txt, <sketch>/<sources + pins.h>, compiled/
 *     4-assemble/assembly.txt
 *     5-apps/<app>/…
 */

export const STEP_FOLDER: Record<BuildStepId, string> = { buy: '1-buy', make: '2-make', program: '3-program', assemble: '4-assemble', apps: '5-apps' };
export const MANIFEST = 'build.json';
export const README = 'README.txt';
/** Where the boards go inside the make step. */
export const BOARDS_FOLDER = 'boards';

export interface PlannedFile {
  /** Relative to the build folder, with forward slashes. A path ending in "/" is a folder whose files are known only once it is written. */
  path: string;
  step: BuildStepId | null;
  /** What it is, in a few words. */
  what: string;
}

/** The build folder is named after the robot. */
export const buildFolderName = (robot: string): string => `${slug(robot)}-build`;

/** A controller's folder inside the program step: its designator and its board ("U1-esp32-devkitc-32ue"). */
export const programFolder = (item: ProgramItem): string => item.folder;

/** The file names of one board, as its folder inside the make step holds them ("boards/pcb1-controller-carrier/…"). */
export const boardFiles = (plan: BuildPlan, board: BoardPlan) => {
  const home = `${BOARDS_FOLDER}/${board.folder}`;
  const base = `${home}/fabrication/${plan.slug}-${slug(board.id)}`;
  // ODB++, IPC-2581, the test netlist and the KiCad project are written by KiCad (brief 211): absent when it is not found.
  return { folder: home, zip: `${base}-gerbers.zip`, gerbers: `${home}/fabrication/gerbers/`, stackup: `${home}/fabrication/stackup.json`, odb: `${base}-odb.zip`, ipc2581: `${base}-ipc2581.xml`, netlist: `${base}-netlist.d356`, project: `${home}/${slug(board.name)}-kicad.zip`, bom: `${home}/assembly/bom.csv`, positions: `${home}/assembly/positions.csv`, guide: `${home}/assembly/assembly-guide.html`, bringUp: `${home}/test/bring-up.txt`, kicad: `${home}/${slug(board.name)}.kicad_pcb` };
};

export function plannedFiles(plan: BuildPlan): PlannedFile[] {
  const files: PlannedFile[] = [
    { path: README, step: null, what: 'What is in this folder, step by step' },
    { path: MANIFEST, step: null, what: 'Every file written, for Robot Studio' },
  ];
  const add = (step: BuildStepId, path: string, what: string) => files.push({ path: `${STEP_FOLDER[step]}/${path}`, step, what });

  if (plan.buy.length || plan.wires.length) {
    add('buy', 'shopping-list.pdf', 'What to buy, laid out to print');
    add('buy', 'shopping-list.csv', 'What to buy, every designator');
  }
  for (const group of plan.make) {
    // A circuit board's substrate is in the parts list; its files are its board's, written below with the board.
    for (const item of group.items) for (const format of item.boardId ? [] : item.formats) add('make', `${group.shop}/${item.file}${MAKE_FORMATS[format].ext}`, `${item.name}, ${item.quantity} ×`);
  }
  if (plan.bench.length) add('make', 'bench-work.txt', 'What is done to the parts after the machines, and the tools it takes');
  for (const board of plan.boards) {
    if (!board.facts) continue;
    const f = boardFiles(plan, board);
    add('make', f.zip, 'Gerber layers and drill file: upload this');
    add('make', f.gerbers, 'One Gerber file per layer, and the drill file');
    add('make', f.stackup, 'The stack the board is ordered with');
    add('make', f.odb, 'The board as ODB++, for houses that take it (with KiCad)');
    add('make', f.ipc2581, 'The board as IPC-2581, the open standard (with KiCad)');
    add('make', f.netlist, 'The netlist a bare board is tested by, IPC-D-356 (with KiCad)');
    add('make', f.project, 'The board as a KiCad project — Altium Designer imports it (with KiCad)');
    add('make', f.bom, 'The parts on the board');
    add('make', f.positions, 'Where each part sits (pick and place)');
    add('make', f.guide, 'What goes where, to solder it by hand: open it in a browser');
    add('make', f.bringUp, 'What to check before the board goes into the robot');
    add('make', f.kicad, 'The board for KiCad');
  }
  for (const item of controllersOf(plan)) {
    const at = (path: string, what: string) => add('program', `${programFolder(item)}/${path}`, what);
    const src = item.sketch ? `${item.sketch}/` : '';
    for (const file of item.files) at(`${src}${file}`, `Source of ${item.partId}`);
    for (const g of item.generated) at(`${src}${g}`, g === item.pinMap ? 'Pin map, made from the wiring' : 'Made from the design: the robot as this board drives it');
    at('HOW-TO.txt', 'How it gets onto the board');
    if (item.route === 'built-in') at('compiled/', 'The compiled program, once it is built');
  }
  if (plan.assembly.stages.length) add('assemble', 'assembly.txt', 'How the robot goes together: the steps, and the kit of each sub-assembly');
  for (const app of plan.apps.flatMap((g) => g.apps)) for (const file of app.files) add('apps', `${app.id}/${file}`, `${app.title}`);
  return files;
}

/** Where a file of an app is in the project package: what the export copies from. */
export const appSource = extensionPath;

// ───────────── what an export wrote (the server writes, the window and agents read) ─────────────

export interface WrittenFile {
  /** Relative to the build folder, with forward slashes. */
  path: string;
  step: BuildStepId | null;
  bytes: number;
}

export interface BuildExport {
  folder: string;
  steps: BuildStepId[];
  files: WrittenFile[];
  /** What could not be written, or is not right yet. */
  warnings: string[];
  finishedAt: string;
  ms: number;
}

export interface ShoppingListExport extends BuildExport {
  /** The folder containing the two shopping list files. */
  destination: string;
}

export interface BuildState {
  /** Where the build of this robot is written. */
  folder: string;
  /** True when a person or an agent chose where; false while it is the app's own exports folder. */
  chosen: boolean;
  last: BuildExport | null;
}

/**
 * The step a file of a build folder written before belongs to now, so that it is cleaned up when that step is written
 * again: the boards were a step of their own (brief 174), and before that two ("board", "program") — a board's files
 * are the make step's now (brief 214), a controller's the program step's.
 */
export function stepNow(file: Pick<WrittenFile, 'path' | 'step'>): BuildStepId | null {
  const step = file.step as string | null;
  if (step === 'boards') return /\/program\/|^3-boards\/bought-boards\//.test(file.path) ? 'program' : 'make';
  if (step === 'board') return 'make';
  return (step as BuildStepId | null) ?? null;
}
