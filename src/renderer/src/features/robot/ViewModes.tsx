import { ChevronDown, Rotate3d } from 'lucide-react';
import { useRef, useState } from 'react';
import { VIEW_DISPLAYS, type ViewDisplay, type ViewProjection } from '@core/robotView';
import { useApp } from '@/state/store';
import { ContextMenu } from '@/ui/ContextMenu';
import { ViewCube } from '@/features/robot/cube/ViewCube';
import { orientItems } from '@/features/robot/menuItems';
import { robotMenuActions } from '@/features/robot/RobotMenu';
import { DisplayIcon, ProjectionIcon } from '@/features/robot/viewIcons';

export const PROJECTION: Record<ViewProjection, { name: string; says: string }> = {
  perspective: { name: 'Perspective', says: 'what is farther away is drawn smaller, as the eye sees it' },
  isometric: { name: 'Isometric', says: 'parallel projection — no vanishing points, equal lengths are drawn equal' },
};

export const DISPLAY: Record<ViewDisplay, { name: string; says: string }> = {
  edges: { name: 'Shaded with edges', says: 'Solid surfaces with every edge drawn. The clearest for building.' },
  shaded: { name: 'Shaded', says: 'Solid surfaces only, without the edge lines.' },
  wireframe: { name: 'Wireframe', says: 'Edges only: see through the robot to what is inside.' },
  realistic: { name: 'Realistic', says: 'Studio light, soft shadows and reflections — close to a rendered picture. Heavier to draw.' },
};

type Menu = 'orient' | 'display';

/**
 * How the robot is drawn (brief 135), as icons beside the name of the robot. Two choices
 * are one button that switches between them: the projection. More than two open a menu
 * under the button that says what each does: the display style — and, beside the projection,
 * where the view looks from: the view cube with the standard views under it (brief 192).
 */
export function ViewModes() {
  const { projection, display } = useApp((s) => s.robotView);
  const setView = useApp((s) => s.setRobotView);
  const facePicked = useApp((s) => s.pickedFace !== null);
  const [menu, setMenu] = useState<{ x: number; y: number; kind: Menu } | null>(null);
  // The press that closes a menu (any press outside it does) must not open it again as a click on its own button.
  const wasOpen = useRef<Menu | null>(null);
  const other: ViewProjection = projection === 'perspective' ? 'isometric' : 'perspective';
  const close = () => setMenu(null);
  const opener = (kind: Menu) => ({
    'aria-haspopup': 'menu' as const,
    'aria-expanded': menu?.kind === kind,
    className: `view-mode ${menu?.kind === kind ? 'open' : ''}`,
    onPointerDown: () => (wasOpen.current = menu?.kind ?? null),
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      if (wasOpen.current === kind) return void (wasOpen.current = null);
      const box = e.currentTarget.getBoundingClientRect();
      setMenu({ x: box.left, y: box.bottom + 8, kind });
    },
  });

  return (
    <>
      <button className="view-mode" title={`${PROJECTION[projection].name}: ${PROJECTION[projection].says}. Click for ${PROJECTION[other].name.toLowerCase()}.`} aria-label={`Projection: ${PROJECTION[projection].name}`} onClick={() => setView({ projection: other })}>
        <ProjectionIcon projection={projection} />
      </button>
      <button {...opener('orient')} title="View orientation: the view cube and the standard views — or hold Ctrl over the view" aria-label="View orientation">
        <Rotate3d size={15} />
        <ChevronDown size={11} />
      </button>
      <button {...opener('display')} title={`Display: ${DISPLAY[display].name}`} aria-label={`Display: ${DISPLAY[display].name}`}>
        <DisplayIcon display={display} />
        <ChevronDown size={11} />
      </button>
      {menu?.kind === 'orient' && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          title="View orientation"
          header={<ViewCube size={170} hint="Click a face, an edge or a corner · drag to turn" onChose={close} />}
          close={close}
          items={orientItems(facePicked, robotMenuActions)}
        />
      )}
      {menu?.kind === 'display' && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          title="How the robot is drawn"
          close={close}
          items={VIEW_DISPLAYS.map((d) => ({ label: DISPLAY[d].name, detail: DISPLAY[d].says, icon: <DisplayIcon display={d} size={17} />, on: d === display, run: () => setView({ display: d }) }))}
        />
      )}
    </>
  );
}
