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
 *     3-boards/<board>/fabrication/<robot>-gerbers.zip, gerbers/…, ODB++, IPC-2581, IPC-D-356 (with KiCad)
 *                     /assembly/bom.csv, positions.csv
 *                     /test/bring-up.txt
 *                     /program/<id>-<board>/HOW-TO.txt, <sketch>/<sources + pins.h>, compiled/
 *                     /<board>.kicad_pcb
 *     3-boards/bought-boards/<id>-<board>/…   controllers that sit on no board of the robot
 *     4-assemble/assembly.txt
 *     5-apps/<app>/…
 */

export const STEP_FOLDER: Record<BuildStepId, string> = { buy: '1-buy', make: '2-make', boards: '3-boards', assemble: '4-assemble', apps: '5-apps' };
export const MANIFEST = 'build.json';
export const README = 'README.txt';
/** Where the controllers go that sit on none of the robot's boards. */
export const BOUGHT_BOARDS = 'bought-boards';

export interface PlannedFile {
  /** Relative to the build folder, with forward slashes. A path ending in "/" is a folder whose files are known only once it is written. */
  path: string;
  step: BuildStepId | null;
  /** What it is, in a few words. */
  what: string;
}

/** The build folder is named after the robot. */
export const buildFolderName = (robot: string): string => `${slug(robot)}-build`;

/** A controller's folder inside the boards step: under the board it sits on, or among the bought boards. */
export const programFolder = (plan: BuildPlan, item: ProgramItem): string => {
  const board = plan.boards.find((b) => b.controllers.includes(item));
  return `${board ? `${board.folder}/program` : BOUGHT_BOARDS}/${item.folder}`;
};

/** The file names of one board's fabrication, as its folder holds them. */
export const boardFiles = (plan: BuildPlan, board: BoardPlan) => {
  const base = `${board.folder}/fabrication/${plan.slug}-${slug(board.id)}`;
  // ODB++, IPC-2581, the test netlist and the KiCad project are written by KiCad (brief 211): absent when it is not found.
  return { zip: `${base}-gerbers.zip`, gerbers: `${board.folder}/fabrication/gerbers/`, odb: `${base}-odb.zip`, ipc2581: `${base}-ipc2581.xml`, netlist: `${base}-netlist.d356`, project: `${board.folder}/${slug(board.name)}-kicad.zip`, bom: `${board.folder}/assembly/bom.csv`, positions: `${board.folder}/assembly/positions.csv`, bringUp: `${board.folder}/test/bring-up.txt`, kicad: `${board.folder}/${slug(board.name)}.kicad_pcb` };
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
    // A circuit board's files are its board's (step 3): Make names them, the boards step writes them.
    for (const item of group.items) for (const format of item.boardId ? [] : item.formats) add('make', `${group.shop}/${item.file}${MAKE_FORMATS[format].ext}`, `${item.name}, ${item.quantity} ×`);
  }
  if (plan.bench.length) add('make', 'bench-work.txt', 'What is done to the parts after the machines, and the tools it takes');
  for (const board of plan.boards) {
    if (!board.facts) continue;
    const f = boardFiles(plan, board);
    add('boards', f.zip, 'Gerber layers and drill file: upload this');
    add('boards', f.gerbers, 'One Gerber file per layer, and the drill file');
    add('boards', f.odb, 'The board as ODB++, for houses that take it (with KiCad)');
    add('boards', f.ipc2581, 'The board as IPC-2581, the open standard (with KiCad)');
    add('boards', f.netlist, 'The netlist a bare board is tested by, IPC-D-356 (with KiCad)');
    add('boards', f.project, 'The board as a KiCad project — Altium Designer imports it (with KiCad)');
    add('boards', f.bom, 'The parts on the board');
    add('boards', f.positions, 'Where each part sits (pick and place)');
    add('boards', f.bringUp, 'What to check before the board goes into the robot');
    add('boards', f.kicad, 'The board for KiCad');
  }
  for (const item of controllersOf(plan)) {
    const at = (path: string, what: string) => add('boards', `${programFolder(plan, item)}/${path}`, what);
    const src = item.sketch ? `${item.sketch}/` : '';
    for (const file of item.files) at(`${src}${file}`, `Source of ${item.partId}`);
    at(`${src}${item.pinMap}`, 'Pin map, made from the wiring');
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

export interface BuildState {
  /** Where the build of this robot is written. */
  folder: string;
  /** True when a person or an agent chose where; false while it is the app's own exports folder. */
  chosen: boolean;
  last: BuildExport | null;
}

/** The steps of a build folder written before the five steps (brief 174), as they are called now: its files are cleaned up with these. */
export const LEGACY_STEP: Record<string, BuildStepId> = { board: 'boards', program: 'boards' };
