import type { StandardView } from './orient';

/**
 * What a key or the view cube asks of the 3D view's camera, or of the part under the pointer. The view (ViewKeys) does it.
 * `look` looks from a direction (the cube's regions, brief 186); an `instant` turn is the cube being dragged, frame by frame.
 */
export type ViewOp =
  | { kind: 'view'; view: StandardView }
  | { kind: 'normal' }
  | { kind: 'look'; from: [number, number, number] }
  | { kind: 'turn'; left: number; up: number; instant?: boolean }
  | { kind: 'pan'; right: number; up: number }
  | { kind: 'zoom'; factor: number }
  | { kind: 'hide' }
  | { kind: 'show' };

export const sendView = (op: ViewOp): void => void window.dispatchEvent(new CustomEvent<ViewOp>('rs:view', { detail: op }));

/** Where the pointer was last over the 3D view of this window, and where that view is on screen. */
export const viewPointer = { x: 0, y: 0, over: false, rect: null as DOMRect | null };

/** Where a menu a key opens is put: at the pointer when it is over the view, else in the middle of the view. */
export function menuPoint(): { x: number; y: number } {
  if (viewPointer.over) return { x: viewPointer.x, y: viewPointer.y };
  const r = viewPointer.rect;
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 };
}
