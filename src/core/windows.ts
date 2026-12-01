import { WORKSPACES, type CodeTool, type Workspace } from './types';

/**
 * The windows of the studio (brief 115). There is the main window, with the top bar,
 * which shows whichever place is asked for; and there are windows of their own, each
 * showing one thing that was taken out of it: a place, or one source file of a controller.
 * A view has one window at most, so its name is also the id of that window.
 */

/** A place of the top bar. Controls is not one: it is a mode of the Robot place (brief 78). */
export type Place = Exclude<Workspace, 'controls'>;

export const PLACES = WORKSPACES.filter((w): w is Place => w !== 'controls');

/** The place a workspace belongs to. */
export const placeOf = (workspace: Workspace): Place => (workspace === 'controls' ? 'assembly' : workspace);

export interface CodeFile {
  partId: string;
  path: string;
}

/** A line of a controller's file that the Code place is asked to open. */
export interface CodeTarget extends CodeFile {
  line: number;
  /** A tool window of the Code place to open beside it (brief 116). */
  tool?: CodeTool;
}

/**
 * What a window of its own shows: a place, one source file — or one piece of the robot being edited by itself
 * (brief 175): a sub-assembly with what is in it, or one part alone.
 */
export type WindowView = { place: Place } | { file: CodeFile } | { assembly: string } | { part: string } | { design: string } | { newDesign: string } | { drawing: string } | { board: string } | { sourceControl: true };

export const isDesign = (view: WindowView | null): view is { design: string } | { newDesign: string } => !!view && ('design' in view || 'newDesign' in view);

/** A made part's manufacturing drawing, seen and edited by itself (brief 211): it takes no place out of the main window. */
export const isDrawing = (view: WindowView | null): view is { drawing: string } => !!view && 'drawing' in view;

/** A circuit board as it is made, by itself (brief 214) — ordered, soldered by its guide, checked —: it takes no place out of the main window. */
export const isBoardMaking = (view: WindowView | null): view is { board: string } => !!view && 'board' in view;

/** The project's Git history by itself (brief 271), opened from the top bar's Git button: it takes no place out of the main window. */
export const SOURCE_CONTROL = 'source-control';
export const isSourceControl = (view: WindowView | null): view is { sourceControl: true } => !!view && 'sourceControl' in view;

/** A view that edits a piece of the robot: it belongs to the Robot place, and takes no place out of the main window. */
export const isEditor = (view: WindowView | null): view is { assembly: string } | { part: string } => !!view && ('assembly' in view || 'part' in view);

export interface StudioWindow {
  /** The name of its view, e.g. "place:schematic", "part:U1" or "design:custom.arm". */
  id: string;
  view: WindowView;
}

/** The id the main window is asked for by. */
export const MAIN_WINDOW = 'main';
/** More windows than this are refused: an agent in a loop must not fill the desktop. */
export const MAX_WINDOWS = 12;

const PART_ID = /^[A-Za-z0-9_-]{1,40}$/;
/** A module id: letters, digits, dots, dashes. */
const MODULE_ID = /^[A-Za-z0-9_.-]{1,120}$/;
/** A file name as a controller has them: no control characters, not too long. */
const validPath = (path: string) => path.length > 0 && path.length <= 200 && !/[\u0000-\u001f]/.test(path);

export function viewKey(view: WindowView): string {
  if ('place' in view) return `place:${view.place}`;
  if ('file' in view) return `file:${view.file.partId}:${view.file.path}`;
  if ('design' in view) return `design:${view.design}`;
  if ('newDesign' in view) return `new-design:${view.newDesign}`;
  if ('drawing' in view) return `drawing:${view.drawing}`;
  if ('board' in view) return `board:${view.board}`;
  if ('sourceControl' in view) return SOURCE_CONTROL;
  return 'assembly' in view ? `assembly:${view.assembly}` : `part:${view.part}`;
}

/** The view a name stands for; null for anything that is not the name of one (it comes from an address, a file, an agent). */
export function parseView(key: unknown): WindowView | null {
  if (typeof key !== 'string') return null;
  if (key === SOURCE_CONTROL) return { sourceControl: true };
  if (key.startsWith('place:')) {
    const place = PLACES.find((p) => p === key.slice(6));
    return place ? { place } : null;
  }
  // Ids are checked for their form only: whether the project has such a thing is asked where the project is.
  if (key.startsWith('assembly:')) return PART_ID.test(key.slice(9)) ? { assembly: key.slice(9) } : null;
  if (key.startsWith('part:')) return PART_ID.test(key.slice(5)) ? { part: key.slice(5) } : null;
  if (key.startsWith('design:')) return MODULE_ID.test(key.slice(7)) ? { design: key.slice(7) } : null;
  if (key.startsWith('new-design:')) return PART_ID.test(key.slice(11)) ? { newDesign: key.slice(11) } : null;
  if (key.startsWith('drawing:')) return MODULE_ID.test(key.slice(8)) ? { drawing: key.slice(8) } : null;
  if (key.startsWith('board:')) return PART_ID.test(key.slice(6)) ? { board: key.slice(6) } : null;
  if (!key.startsWith('file:')) return null;
  const cut = key.indexOf(':', 5);
  const partId = key.slice(5, cut);
  const path = key.slice(cut + 1);
  return cut > 5 && PART_ID.test(partId) && validPath(path) ? { file: { partId, path } } : null;
}

/** The places that are in a window of their own. */
export const heldPlaces = (windows: StudioWindow[]): Place[] => windows.flatMap((w) => ('place' in w.view ? [w.view.place] : []));

/**
 * True when a window is where a place is shown: a window of its own shows its one place
 * (and the modes of it); the main window shows every place that is not out.
 */
export function showsPlace(own: WindowView | null, windows: StudioWindow[], workspace: Workspace): boolean {
  const place = placeOf(workspace);
  return own ? 'place' in own && own.place === place : !heldPlaces(windows).includes(place);
}

/** Where the main window goes when the place it shows is taken out: Robot, else the first place still in it; null when none is left. */
export const fallbackPlace = (held: Place[]): Place | null => PLACES.find((p) => !held.includes(p)) ?? null;
