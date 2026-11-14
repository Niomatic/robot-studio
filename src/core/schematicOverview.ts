import { projectBoards } from './boards';
import type { Project } from './types';

export const MAX_OVERVIEW_COORDINATE = 100000;
export const MAX_OVERVIEW_POSITIONS = 512;
export const SCHEMATIC_OVERVIEW_GROUP_KEYS = ['actuators', 'batteries', 'modules'] as const;
export interface OverviewPosition { x: number; y: number }
export interface SchematicOverviewLayout { positions: Record<string, OverviewPosition> }
export type OverviewPositionsPatch = Record<string, OverviewPosition | null>;

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

export function schematicOverviewNodeKeys(project: Project): string[] {
  return [...projectBoards(project).map((board) => `board:${board.id}`), ...SCHEMATIC_OVERVIEW_GROUP_KEYS];
}

function entries(value: unknown): [string, unknown][] {
  if (!record(value)) throw new Error('Overview positions must be a record of node keys to {x, y} coordinates.');
  const result = Object.entries(value);
  if (result.length > MAX_OVERVIEW_POSITIONS) throw new Error(`An overview can store at most ${MAX_OVERVIEW_POSITIONS} custom positions.`);
  return result;
}

function position(value: unknown, key: string): OverviewPosition {
  if (!record(value) || Object.keys(value).length !== 2 || !Object.hasOwn(value, 'x') || !Object.hasOwn(value, 'y')
    || typeof value.x !== 'number' || typeof value.y !== 'number' || !Number.isFinite(value.x) || !Number.isFinite(value.y)
    || Math.abs(value.x) > MAX_OVERVIEW_COORDINATE || Math.abs(value.y) > MAX_OVERVIEW_COORDINATE) throw new Error(`Overview position ${key} needs finite x/y coordinates between -${MAX_OVERVIEW_COORDINATE} and ${MAX_OVERVIEW_COORDINATE}.`);
  return { x: value.x, y: value.y };
}

/** Commands validate the complete patch before writing any one position. */
export function validateOverviewPositionsPatch(project: Project, value: unknown): OverviewPositionsPatch {
  const keys = new Set(schematicOverviewNodeKeys(project));
  return Object.fromEntries(entries(value).map(([key, value]) => {
    if (!keys.has(key)) throw new Error(`Overview target "${key}" no longer exists. Use an existing board:<id>, actuators, batteries or modules.`);
    return [key, value === null ? null : position(value, key)];
  }));
}

/** Defaults stay in the renderer; this returns only saved overrides and never changes the project. */
export function schematicOverviewPositions(project: Project): Record<string, OverviewPosition> {
  const layout = project.schematicOverview;
  if (layout === undefined) return {};
  if (!record(layout) || Object.keys(layout).length !== 1 || !Object.hasOwn(layout, 'positions')) throw new Error('Schematic overview accepts only a positions record.');
  const keys = new Set(schematicOverviewNodeKeys(project));
  return Object.fromEntries(entries(layout.positions).flatMap(([key, value]) => {
    if (!SCHEMATIC_OVERVIEW_GROUP_KEYS.includes(key as typeof SCHEMATIC_OVERVIEW_GROUP_KEYS[number]) && !/^board:[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key)) throw new Error(`Unknown overview node key "${key}".`);
    const at = position(value, key);
    return keys.has(key) ? [[key, at]] : [];
  }));
}

/** Deleted boards lose only their drawing override; undo restores it with the document. */
export function normalizeSchematicOverview(project: Project): void {
  const positions = schematicOverviewPositions(project);
  if (Object.keys(positions).length) project.schematicOverview = { positions };
  else delete project.schematicOverview;
}
