import { slug, type BuildPlan, type BuildStepId } from './plan';

/**
 * The build folder: one folder per step, numbered in the order they are done, every file
 * named after what it is. The window draws this tree and the export writes exactly it.
 *
 *   <robot>-build/
 *     README.txt, build.json
 *     1-make/<process>/<part>_x<qty>.stl|step
 *     2-circuit-board/<robot>-gerbers.zip, gerbers/…, bom.csv, positions.csv, <robot>.kicad_pcb
 *     3-buy/shopping-list.pdf, shopping-list.csv
 *     4-program/<id>-<board>/HOW-TO.txt, <sketch>/<sources + pins.h> (or the files, for Linux), compiled/
 */

export const STEP_FOLDER: Record<BuildStepId, string> = { make: '1-make', board: '2-circuit-board', buy: '3-buy', program: '4-program' };
export const MANIFEST = 'build.json';
export const README = 'README.txt';

export interface PlannedFile {
  /** Relative to the build folder, with forward slashes. A path ending in "/" is a folder whose files are known only once it is written. */
  path: string;
  step: BuildStepId | null;
  /** What it is, in a few words. */
  what: string;
}

/** The build folder is named after the robot. */
export const buildFolderName = (robot: string): string => `${slug(robot)}-build`;

export function plannedFiles(plan: BuildPlan): PlannedFile[] {
  const files: PlannedFile[] = [
    { path: README, step: null, what: 'What is in this folder, step by step' },
    { path: MANIFEST, step: null, what: 'Every file written, for Robot Studio' },
  ];
  const add = (step: BuildStepId, path: string, what: string) => files.push({ path: `${STEP_FOLDER[step]}/${path}`, step, what });

  for (const group of plan.make) {
    for (const item of group.items) for (const format of item.formats) add('make', `${group.process}/${item.file}.${format}`, `${item.name}, ${item.quantity} ×`);
  }
  if (plan.board) {
    add('board', `${plan.slug}-gerbers.zip`, 'Gerber layers and drill file: upload this');
    add('board', 'gerbers/', 'One Gerber file per layer, and the drill file');
    add('board', 'bom.csv', 'The parts on the board');
    add('board', 'positions.csv', 'Where each part sits (pick and place)');
    add('board', `${plan.slug}.kicad_pcb`, 'The board for KiCad');
  }
  if (plan.buy.length || plan.wires.length) {
    add('buy', 'shopping-list.pdf', 'What to buy, laid out to print');
    add('buy', 'shopping-list.csv', 'What to buy, every designator');
  }
  for (const item of plan.program) {
    const at = (path: string, what: string) => add('program', `${item.folder}/${path}`, what);
    const src = item.sketch ? `${item.sketch}/` : '';
    for (const file of item.files) at(`${src}${file}`, `Source of ${item.partId}`);
    at(`${src}${item.pinMap}`, 'Pin map, made from the wiring');
    at('HOW-TO.txt', 'How it gets onto the board');
    if (item.route === 'built-in') at('compiled/', 'The compiled program, once it is built');
  }
  return files;
}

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
