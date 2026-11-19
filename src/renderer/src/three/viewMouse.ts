import { MOUSE } from 'three';
import { useSetting } from '@/state/settings';

/**
 * How every 3D view takes the mouse (brief 122), the same as the flat sheets: the left button turns the view,
 * the wheel pressed and dragged moves it (the right button too), the wheel zooms. Parts are picked and dragged
 * with the left button only, so a pressed wheel over a part never selects or moves it.
 */
export const VIEW_MOUSE = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN };

/**
 * The zoom speed of a 3D view's orbit controls, turned round when the person's settings say the wheel forward zooms out
 * (brief 177). three's OrbitControls takes a negative speed as that; a pinch on a touch screen turns round with it.
 */
export function useZoomSpeed(base = 1): number {
  return useSetting('general.wheelZoom') === 'out' ? -base : base;
}
