import { LEFT, NEAR, OUTLINE, RIGHT, TOP } from '@/features/robot/viewIcons';
import type { StandardView } from './orient';

/**
 * A standard view's icon: the view icons' cube, seen from the front-right-top corner, with the face that
 * view looks at filled. A face on the far side (back, left, bottom) is drawn behind the cube's hidden edges.
 */
const FACE: Record<Exclude<StandardView, 'isometric'>, string> = {
  front: LEFT,
  right: RIGHT,
  top: TOP,
  back: 'M12 3 19.8 7.5V16.5L12 12Z',
  left: 'M12 3 4.2 7.5V16.5L12 12Z',
  bottom: 'M19.8 16.5 12 21 4.2 16.5 12 12Z',
};
const HIDDEN = 'M12 12V3M12 12 19.8 16.5M12 12 4.2 16.5';
const FAR = new Set<StandardView>(['back', 'left', 'bottom']);

export function OrientIcon({ view, size = 14 }: { view: StandardView; size?: number }) {
  const far = FAR.has(view);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {view === 'isometric' ? (
        <g stroke="none" fill="currentColor">
          <path d={TOP} opacity={0.3} />
          <path d={LEFT} opacity={0.58} />
          <path d={RIGHT} opacity={0.88} />
        </g>
      ) : (
        <path d={FACE[view]} stroke="none" fill="currentColor" opacity={far ? 0.4 : 0.75} />
      )}
      <path d={OUTLINE} />
      {far ? <path d={HIDDEN} strokeDasharray="2 2.4" strokeWidth={1.4} /> : <path d={NEAR} />}
    </svg>
  );
}
