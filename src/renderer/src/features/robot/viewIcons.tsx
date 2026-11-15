import type { ReactNode } from 'react';
import type { ViewDisplay, ViewProjection } from '@core/robotView';

/**
 * The icons of the view's projection and display style (brief 135): one cube, drawn the
 * way each of them draws the robot, so the icon says what the button will do. In the
 * line weight of the app's other icons; they take the colour of their text.
 */

const frame = (size: number, children: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

// A cube seen from a corner: its outline is a hexagon, its three near edges meet in the middle.
export const OUTLINE = 'M12 3 19.8 7.5V16.5L12 21 4.2 16.5V7.5Z';
export const NEAR = 'M12 12 4.2 7.5M12 12 19.8 7.5M12 12V21';
export const TOP = 'M12 3 19.8 7.5 12 12 4.2 7.5Z';
export const LEFT = 'M4.2 7.5 12 12V21L4.2 16.5Z';
export const RIGHT = 'M19.8 7.5 12 12V21L19.8 16.5Z';

/** Three faces in three tones, as light from above gives them. */
const tones = (
  <g stroke="none" fill="currentColor">
    <path d={TOP} opacity={0.3} />
    <path d={LEFT} opacity={0.58} />
    <path d={RIGHT} opacity={0.88} />
  </g>
);

const DISPLAY: Record<ViewDisplay, ReactNode> = {
  edges: (
    <>
      <path d={OUTLINE} fill="currentColor" fillOpacity={0.28} />
      <path d={NEAR} />
    </>
  ),
  shaded: tones,
  wireframe: (
    <>
      <path d={OUTLINE} />
      <path d={NEAR} />
      {/* The three edges behind, which a solid cube hides. */}
      <path d="M12 12V3M12 12 4.2 16.5M12 12 19.8 16.5" strokeWidth={1.2} strokeDasharray="1.6 2.4" />
    </>
  ),
  realistic: (
    <>
      {/* The cube stands on a floor and throws a shadow on it. */}
      <ellipse cx={13.5} cy={20.2} rx={8.5} ry={2.3} stroke="none" fill="currentColor" opacity={0.3} />
      <g transform="translate(1.8 0.2) scale(0.85)">{tones}</g>
      <path d="M19.5 1.6v3.4M17.8 3.3h3.4" strokeWidth={1.4} />
    </>
  ),
};

const PROJECTION: Record<ViewProjection, ReactNode> = {
  // A box looked into: its far end is drawn smaller.
  perspective: (
    <>
      <rect x={3} y={3} width={18} height={18} rx={1.5} />
      <rect x={8.5} y={8.5} width={7} height={7} rx={0.6} />
      <path d="M3.6 3.6 8.5 8.5M20.4 3.6 15.5 8.5M20.4 20.4 15.5 15.5M3.6 20.4 8.5 15.5" />
    </>
  ),
  // The same box with every edge parallel: far and near are the same size.
  isometric: (
    <>
      <path d={OUTLINE} />
      <path d={NEAR} />
    </>
  ),
};

export const DisplayIcon = ({ display, size = 15 }: { display: ViewDisplay; size?: number }) => frame(size, DISPLAY[display]);
export const ProjectionIcon = ({ projection, size = 15 }: { projection: ViewProjection; size?: number }) => frame(size, PROJECTION[projection]);
