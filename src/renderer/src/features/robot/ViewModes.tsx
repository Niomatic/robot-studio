import { ChevronDown } from 'lucide-react';
import { useRef, useState } from 'react';
import { VIEW_DISPLAYS, type ViewDisplay, type ViewProjection } from '@core/robotView';
import { useApp } from '@/state/store';
import { ContextMenu } from '@/ui/ContextMenu';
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

/**
 * How the robot is drawn (brief 135), as icons beside the name of the robot. Two choices
 * are one button that switches between them: the projection. More than two open a menu
 * under the button that says what each does: the display style.
 */
export function ViewModes() {
  const { projection, display } = useApp((s) => s.robotView);
  const setView = useApp((s) => s.setRobotView);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  // The press that closes the menu (any press outside it does) must not open it again as a click on its own button.
  const wasOpen = useRef(false);
  const other: ViewProjection = projection === 'perspective' ? 'isometric' : 'perspective';

  return (
    <>
      <button className="view-mode" title={`${PROJECTION[projection].name}: ${PROJECTION[projection].says}. Click for ${PROJECTION[other].name.toLowerCase()}.`} aria-label={`Projection: ${PROJECTION[projection].name}`} onClick={() => setView({ projection: other })}>
        <ProjectionIcon projection={projection} />
      </button>
      <button
        className={`view-mode ${menu ? 'open' : ''}`}
        title={`Display: ${DISPLAY[display].name}`}
        aria-label={`Display: ${DISPLAY[display].name}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onPointerDown={() => (wasOpen.current = !!menu)}
        onClick={(e) => {
          if (wasOpen.current) return void (wasOpen.current = false);
          const box = e.currentTarget.getBoundingClientRect();
          setMenu({ x: box.left, y: box.bottom + 8 });
        }}
      >
        <DisplayIcon display={display} />
        <ChevronDown size={11} />
      </button>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          title="How the robot is drawn"
          close={() => setMenu(null)}
          items={VIEW_DISPLAYS.map((d) => ({ label: DISPLAY[d].name, detail: DISPLAY[d].says, icon: <DisplayIcon display={d} size={17} />, on: d === display, run: () => setView({ display: d }) }))}
        />
      )}
    </>
  );
}
