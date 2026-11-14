import type { Theme } from '@core/types';

/**
 * The colours of a 3D scene in each theme. three.js wants plain colours, so they cannot
 * come from the style sheet; `background` must stay equal to --bg-0 in tokens.css.
 */
export const SCENE: Record<Theme, { background: string; gridMinor: string; gridMajor: string; reflections: string; sky: string; ground: string }> = {
  dark: { background: '#0a0c10', gridMinor: '#171b23', gridMajor: '#262c39', reflections: '#10131a', sky: '#dfe7ff', ground: '#1a1d26' },
  light: { background: '#e4e7ec', gridMinor: '#d4d8df', gridMajor: '#bcc2cc', reflections: '#c9ced7', sky: '#ffffff', ground: '#aab1bd' },
};

/** The PCB has a neutral inspection studio, with material colors independent of the chrome. */
export const PCB_STUDIO: Record<Theme, { background: string; sky: string; ground: string; shadow: string }> = {
  dark: { background: '#30343b', sky: '#ffffff', ground: '#a0a8b7', shadow: '#101319' },
  light: { background: '#e1e4e9', sky: '#ffffff', ground: '#b4bbc6', shadow: '#333b48' },
};
