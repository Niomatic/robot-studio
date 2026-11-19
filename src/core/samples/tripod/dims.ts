import type { Vec2 } from '../../types';
import type { LegSpec } from '../hexapod/dims';
import { TOP } from '../hexapod/dims';

/** T2 uses the H1 leg interfaces; only its chassis, shell and three-leg layout change. */
export const polar = (radius: number, degrees: number): Vec2 => {
  const a = degrees * Math.PI / 180;
  return [radius * Math.cos(a), radius * Math.sin(a)];
};

export const LEGS: LegSpec[] = [0, 120, 240].map((dir, i) => ({
  id: `T${i + 1}`,
  label: ['front', 'rear left', 'rear right'][i],
  at: polar(75, dir),
  dir,
}));

export const FRAME_POSTS: Vec2[] = [60, 180, 300].map((a) => polar(40, a));
export const COVER_ANGLES = [45, 75, 165, 195, 285, 315];
export const COVER_POSTS: Vec2[] = COVER_ANGLES.map((a) => polar(83, a));
export const CRADLE_HOLES: Vec2[] = [-25, 25].flatMap((x) => [-28, 28].map((y): Vec2 => [x, y]));
export const COVER_Z = TOP + 35;
export const SHELL_Z = COVER_Z + 6;
export const BAND_Z = SHELL_Z;
export const BAND_HEIGHT = 40;
export const UPPER_RING_Z = BAND_Z + BAND_HEIGHT;
export const ROOF_Z = UPPER_RING_Z + 5;
export const ROOF_HEIGHT = 42;
export const CROWN_Z = ROOF_Z + ROOF_HEIGHT;
export const PANEL_YAWS = [0, 60, 120, 180, 240, 300];
export const CAGE_POSTS = PANEL_YAWS.map((a) => polar(83, a + 30));
export const DECK_POSTS = [0, 120, 240].map((a) => polar(30, a));
export const HUB_HOLES = [0, 120, 240].map((a) => polar(20, a));
/** Camera Module 3: its lens is 2.6 mm above the board origin and looks radially outward. */
export const CAMERA = { angle: 0, radius: 101, z: 202.4, opticalZ: 205, aperture: 16 } as const;
export const COLORS = {
  frame: '#343d49',
  cover: '#e5e8ed',
  collar: '#242e3b',
  inlay: '#dceaf1',
} as const;
