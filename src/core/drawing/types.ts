import type { Vec2, Vec3 } from '../types';

/**
 * What a drawing is made of. A drawing is derived from the solid and from the part's
 * manufacturing data, like a mesh: nothing here is stored in the project.
 */

/** A piece of a projected outline in the plane of its view: mm, +x to the right, +y up. */
export type Curve2 =
  | { kind: 'line'; a: Vec2; b: Vec2 }
  /** Counter-clockwise from `from` to `to`, in degrees; a full circle runs from 0 to 360. */
  | { kind: 'arc'; c: Vec2; r: number; from: number; to: number }
  | { kind: 'poly'; points: Vec2[] };

/** A view asked of the kernel: the part seen from `out` (the direction toward the viewer), `right` to the right on paper. */
export interface ViewRequest {
  id: string;
  out: Vec3;
  right: Vec3;
  /** Also the edges that lie behind material. */
  hidden: boolean;
  /** A section: what lies nearer the viewer than this distance along `out` is cut away first. `out` must lie along an axis. */
  cutAt?: number;
}

export interface ViewLines {
  id: string;
  visible: Curve2[];
  hidden: Curve2[];
  /** A section: the outline of the faces the cut made, one list of curves per closed loop. */
  cut?: Curve2[][];
  /** Why this view could not be made; its lines are then empty. */
  error?: string;
}

/** A cylindrical face and how far it runs: `from` … `to` along `axis`, measured from `center`. */
export interface CylinderFace {
  center: Vec3;
  axis: Vec3;
  radius: number;
  hole: boolean;
  from: number;
  to: number;
  /** How much of the full turn it covers, 0 … 1. */
  sweep: number;
  /** A hole: whether material closes it just beyond its `from` end and its `to` end. */
  closed?: [boolean, boolean];
}

/** What the kernel measures for one drawing. */
export interface DrawingGeometry {
  views: ViewLines[];
  cylinders: CylinderFace[];
}

// ───────────── the sheet ─────────────

/** The kinds of line on a drawing (ISO 128): outlines thick, the rest thin; hidden edges dashed, centre lines in long and short dashes. */
export type Stroke = 'visible' | 'hidden' | 'centre' | 'thin' | 'frame';

/**
 * One thing drawn on a sheet. Sheet coordinates are mm from the bottom-left corner, +y up; angles in degrees,
 * counter-clockwise. `owner` says what it belongs to, for an editor that picks it (brief 211): "view:main" (its
 * outline), "auto:<key>" (a dimension the drawing made itself), "item:<id>" (one a person or an agent added), "sheet".
 * The file writers do not read it.
 */
export type Mark = (
  | { kind: 'line'; a: Vec2; b: Vec2; stroke: Stroke }
  | { kind: 'arc'; c: Vec2; r: number; from: number; to: number; stroke: Stroke }
  | { kind: 'poly'; points: Vec2[]; stroke: Stroke }
  /** A filled shape: an arrowhead. */
  | { kind: 'fill'; points: Vec2[] }
  /** Text standing on `at`: its left end, its middle or its right end there. `turn` turns it about that point. */
  | { kind: 'text'; at: Vec2; text: string; size: number; anchor?: 'middle' | 'end'; bold?: boolean; turn?: number }
) & { owner?: string };

export interface Sheet {
  width: number;
  height: number;
  marks: Mark[];
}
