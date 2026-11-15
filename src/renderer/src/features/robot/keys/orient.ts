import { Vector3 } from 'three';
import { DEG2RAD } from '@core/math';

/**
 * Where the 3D view looks from, for the keys of the view (SolidWorks' standard views, the arrow keys).
 * A direction is always from what is looked at toward the camera, as a unit vector; the world is Z-up,
 * so the robot's front is the side that faces −Y, as in the view the studio opens on.
 */

export type StandardView = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'isometric';

/** SolidWorks' seven standard views, in the order of Ctrl+1 … Ctrl+7 (SolidWorks' X-right, Y-up, Z-toward-you taken into the studio's Z-up world). */
export const STANDARD_VIEWS: { id: StandardView; label: string; key: string; from: [number, number, number] }[] = [
  { id: 'front', label: 'Front', key: '1', from: [0, -1, 0] },
  { id: 'back', label: 'Back', key: '2', from: [0, 1, 0] },
  { id: 'left', label: 'Left', key: '3', from: [-1, 0, 0] },
  { id: 'right', label: 'Right', key: '4', from: [1, 0, 0] },
  { id: 'top', label: 'Top', key: '5', from: [0, 0, 1] },
  { id: 'bottom', label: 'Bottom', key: '6', from: [0, 0, -1] },
  { id: 'isometric', label: 'Isometric', key: '7', from: [1, -1, 1] },
];

/**
 * The orbit controls keep +Z up on screen and cannot look straight along it: a view from above or below
 * is tilted this little (radians) toward the front, which also decides which way is up on screen —
 * +Y from above, −Y from below, as SolidWorks has its Top and Bottom views.
 */
const POLE = 1e-4;

/** A direction that the view can take: one that looks along ±Z is tilted toward −Y by a hair. */
export function viewable(dir: Vector3): Vector3 {
  const d = dir.clone().normalize();
  if (Math.hypot(d.x, d.y) > POLE / 2) return d;
  return new Vector3(0, -Math.sin(POLE), Math.sign(d.z || 1) * Math.cos(POLE));
}

export function viewDirection(view: StandardView): Vector3 {
  return viewable(new Vector3(...STANDARD_VIEWS.find((v) => v.id === view)!.from));
}

/** The one of the six square views (not the isometric) that is closest to looking from `dir`. */
export function nearestSquare(dir: Vector3): StandardView {
  let best: StandardView = 'front';
  let score = -Infinity;
  for (const v of STANDARD_VIEWS) {
    if (v.id === 'isometric') continue;
    const s = dir.dot(new Vector3(...v.from));
    if (s > score) [best, score] = [v.id, s];
  }
  return best;
}

/** Right and up on screen, in the world, for a view from `dir` (the camera keeps +Z up). */
export function screenAxes(dir: Vector3): { right: Vector3; up: Vector3 } {
  const right = new Vector3(0, 0, 1).cross(dir);
  if (right.lengthSq() < 1e-12) right.set(1, 0, 0);
  right.normalize();
  return { right, up: dir.clone().cross(right).normalize() };
}

/**
 * Turns the model as an arrow key says (degrees): `left` turns it to the left about the vertical, `up` tips
 * its front upward — so the camera goes the other way. Over the top or under the bottom it stops, as the mouse does.
 */
export function turned(dir: Vector3, left: number, up: number): Vector3 {
  const theta = Math.atan2(dir.y, dir.x) + left * DEG2RAD;
  const phi = Math.min(Math.PI - POLE, Math.max(POLE, Math.acos(Math.max(-1, Math.min(1, dir.z))) + up * DEG2RAD));
  return new Vector3(Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi));
}

/** How far the model moves for a press of Ctrl+arrow: a tenth of what the view shows from top to bottom. */
export const PAN_STEP = 0.1;
/** How much a press of Z or Shift+Z changes the size of the picture. */
export const ZOOM_STEP = 1.25;

/**
 * Where the looked-at point goes when the model is moved by `right` / `up` (in heights of the view) on screen.
 * `height` is how much of the world the view shows from top to bottom there (mm).
 */
export function panned(target: Vector3, dir: Vector3, right: number, up: number, height: number): Vector3 {
  const axes = screenAxes(dir);
  // The model moves one way on screen: the point the camera looks at moves the other.
  return target.clone().addScaledVector(axes.right, -right * height).addScaledVector(axes.up, -up * height);
}

/**
 * Normal to a face (SolidWorks' Normal To): looking straight at a flat face from outside it, or along the axis
 * of a round one from the side the view is already on.
 */
export function faceOn(axis: Vector3, round: boolean, dir: Vector3): Vector3 {
  const a = axis.clone().normalize();
  return viewable(round && a.dot(dir) < 0 ? a.negate() : a);
}
