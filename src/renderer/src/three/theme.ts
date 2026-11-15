import type { Theme } from '@core/types';

/**
 * The colours of a 3D scene in each theme. three.js wants plain colours, so they cannot
 * come from the style sheet; `background` must stay equal to --bg-0 in tokens.css.
 */
export const SCENE: Record<Theme, { background: string; gridMinor: string; gridMajor: string; reflections: string; sky: string; ground: string; wire: string }> = {
  dark: { background: '#0a0c10', gridMinor: '#171b23', gridMajor: '#262c39', reflections: '#10131a', sky: '#dfe7ff', ground: '#1a1d26', wire: '#a9b4c8' },
  light: { background: '#e4e7ec', gridMinor: '#d4d8df', gridMajor: '#bcc2cc', reflections: '#c9ced7', sky: '#ffffff', ground: '#aab1bd', wire: '#2c3442' },
};

/**
 * The realistic display (brief 135) has a studio of its own. Its light is the same in both themes — a part
 * looks the same in either — and the theme chooses the backdrop and the floor, which is lit and takes the shadows.
 * Every pixel of that display goes through the tone mapping, the backdrop too: `background` is what goes in —
 * on screen it is #2b2f37 in the dark theme and #e2e2e2 (as light as the curve gets) in the light one.
 */
export const STUDIO: Record<Theme, { background: string; floor: string }> = {
  dark: { background: '#3a3d44', floor: '#4a4f5a' },
  // Lit, this floor is as light as the backdrop: a lighter one would wash its own shadows out.
  light: { background: '#ffffff', floor: '#aeb1b7' },
};

/** The PCB has a neutral inspection studio, with material colors independent of the chrome. */
export const PCB_STUDIO: Record<Theme, { background: string; sky: string; ground: string; shadow: string }> = {
  dark: { background: '#30343b', sky: '#ffffff', ground: '#a0a8b7', shadow: '#101319' },
  light: { background: '#e1e4e9', sky: '#ffffff', ground: '#b4bbc6', shadow: '#333b48' },
};
