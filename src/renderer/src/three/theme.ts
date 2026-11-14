import type { Theme } from '@core/types';

/**
 * The colours of a 3D scene in each theme. three.js wants plain colours, so they cannot
 * come from the style sheet; `background` must stay equal to --bg-0 in tokens.css.
 */
/** A wire is drawn in its own colour, except when it is selected, was just changed by the agent, or is in the way of something. */
export const WIRE_TINT = { selected: '#4c8dff', agent: '#1fa893', problem: '#ff4d57' } as const;

export const SCENE: Record<Theme, { background: string; gridMinor: string; gridMajor: string; reflections: string; sky: string; ground: string }> = {
  dark: { background: '#0a0c10', gridMinor: '#171b23', gridMajor: '#262c39', reflections: '#10131a', sky: '#dfe7ff', ground: '#1a1d26' },
  light: { background: '#e4e7ec', gridMinor: '#d4d8df', gridMajor: '#bcc2cc', reflections: '#c9ced7', sky: '#ffffff', ground: '#aab1bd' },
};
