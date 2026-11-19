import { useMemo, useRef, useState } from 'react';
import { Quaternion, Vector3 } from 'three';
import { sendView } from '@/features/robot/keys/viewBus';
import { useCameraPose } from './cameraPose';
import { CUBE_FACES, CUBE_REGIONS, drawCube, regionAt, regionOf } from './cubeModel';
import './cube.css';

/** Light on the cube from above, front and right — fixed to the robot, so a face keeps its tone as the view turns. */
const LIGHT = new Vector3(0.35, -0.55, 0.85).normalize();
/** How much a face is lit (> 0) or in shade (< 0): a sheen on the faces toward the light, a shadow on those away from it. */
const TONE = new Map(CUBE_FACES.map((f) => [f.id, new Vector3(...f.n).dot(LIGHT)]));
const KIND = new Map(CUBE_REGIONS.map((r) => [r.key, r.kind]));

/**
 * The view cube (brief 186): the robot's orientation as a cube seen from where the camera is. A click on a face,
 * an edge or a corner turns the view to look from there; dragging it turns the view as it goes. It follows the
 * camera live, so it is always the robot as it is shown. `onChose` is told after a click chose a view. With a `hint` it has
 * a line under it: the place under the pointer, or where the view looks from, or else the hint.
 */
export function ViewCube({ size, hint, onChose }: { size: number; hint?: string; onChose?(): void }) {
  const pose = useCameraPose();
  const [hover, setHover] = useState<string | null>(null);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const cube = useMemo(() => (pose ? drawCube(new Quaternion(...pose.q), pose.parallel, size) : null), [pose, size]);
  const current = useMemo(() => (pose ? regionAt(new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...pose.q))) : undefined), [pose]);
  if (!cube) return null;

  const choose = (key: string) => {
    const region = regionOf(key);
    if (!region) return;
    sendView({ kind: 'look', from: region.dir });
    onChose?.();
  };
  // A press on the cube is a click on a region, or — once it moves — a drag that turns the view with the pointer.
  const down = (e: React.PointerEvent, key: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const perPixel = 170 / size;
    press.current = { x: e.clientX, y: e.clientY, moved: false };
    const move = (m: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      const dx = m.clientX - p.x, dy = m.clientY - p.y;
      if (!p.moved && Math.hypot(dx, dy) < 4) return;
      p.moved = true;
      p.x = m.clientX;
      p.y = m.clientY;
      // As the orbit does: dragging right turns the model right, dragging down shows more of its top.
      sendView({ kind: 'turn', left: -dx * perPixel, up: -dy * perPixel, instant: true });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const p = press.current;
      press.current = null;
      if (p && !p.moved) choose(key);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const named = hover ? regionOf(hover) : undefined;
  return (
    <div className="view-cube">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="View cube: click a face, an edge or a corner to look from there; drag to turn the view" onContextMenu={(e) => e.preventDefault()}>
        {cube.hidden.map(([x1, y1, x2, y2], i) => (
          <line key={i} className="vc-hidden" x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
        {cube.faces.map((face) => (
          <g key={face.id} className="vc-face">
            <polygon className="vc-base" points={face.outline} />
            <polygon className={TONE.get(face.id)! > 0 ? 'vc-light' : 'vc-dark'} points={face.outline} opacity={Math.abs(TONE.get(face.id)!) * (TONE.get(face.id)! > 0 ? 0.07 : 0.26)} />
            {face.tiles.map((tile) => (
              <polygon
                key={tile.key}
                className={`vc-tile ${KIND.get(tile.key)}${hover === tile.key ? ' hover' : ''}${current?.key === tile.key ? ' on' : ''}`}
                points={tile.points}
                onPointerEnter={() => !press.current && setHover(tile.key)}
                onPointerLeave={() => setHover((h) => (h === tile.key ? null : h))}
                onPointerDown={(e) => down(e, tile.key)}
              />
            ))}
            <polygon className="vc-outline" points={face.outline} />
            <text className={`vc-label${hover === face.key ? ' hover' : ''}`} transform={face.text} opacity={Math.max(0, Math.min(1, (face.facing - 0.12) / 0.35))}>
              {face.label.toUpperCase()}
            </text>
          </g>
        ))}
      </svg>
      {hint && <div className="vc-caption">{named ? named.name : current ? `Looking from: ${current.name}` : hint}</div>}
    </div>
  );
}
