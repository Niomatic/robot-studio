import { Vector3 } from 'three';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { Vec2 } from '@core/types';
import { componentMatrix, type Board3DScene } from './board3d';
import { boardPadOutline } from './boardGeometry';

export interface BoardSurfaceArtwork {
  lines: Vec2[][];
  labels: { text: string; at: Vec2; height: number; align: 'left' | 'center' }[];
  pads: Vec2[][];
}

/** Derived review marks, not a separate fabrication silkscreen or invented component interiors. */
export function boardSurfaceArtwork(scene: Board3DScene, side: 'top' | 'bottom'): BoardSurfaceArtwork {
  const lines: Vec2[][] = [], labels: BoardSurfaceArtwork['labels'] = [];
  for (const component of scene.components.filter((item) => item.bottom === (side === 'bottom'))) {
    const matrix = componentMatrix(component), polygon = resolvedFootprint(component.def).courtyard.map(([x, y]) => {
      const point = new Vector3(x, y, 0).applyMatrix4(matrix);
      return [point.x, point.y] as Vec2;
    });
    for (let i = 0; i < polygon.length; i++) {
      const point = polygon[i], before = polygon[(i + polygon.length - 1) % polygon.length], after = polygon[(i + 1) % polygon.length];
      const arm = (toward: Vec2): Vec2 => {
        const fraction = Math.min(.18, 1.2 / Math.max(.01, Math.hypot(toward[0] - point[0], toward[1] - point[1])));
        return [point[0] + (toward[0] - point[0]) * fraction, point[1] + (toward[1] - point[1]) * fraction];
      };
      lines.push([arm(before), point, arm(after)]);
    }
    if (polygon.length) {
      const xs = polygon.map(([x]) => x), ys = polygon.map(([, y]) => y);
      labels.push({ text: component.id, at: [(Math.min(...xs) + Math.max(...xs)) / 2, side === 'top' ? Math.max(...ys) + .9 : Math.min(...ys) - .9], height: 1.25, align: 'center' });
    }
  }
  labels.push({ text: `${scene.boardId}  ${scene.width} × ${scene.height} mm`, at: [-scene.width / 2 + 2.5, side === 'top' ? -scene.height / 2 + 2.5 : scene.height / 2 - 2.5], height: 1.15, align: 'left' });
  return { lines, labels, pads: [...scene.pads, ...scene.vias].map(boardPadOutline) };
}
