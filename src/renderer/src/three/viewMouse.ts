import { MOUSE } from 'three';

/**
 * How every 3D view takes the mouse (brief 122), the same as the flat sheets: the left button turns the view,
 * the wheel pressed and dragged moves it (the right button too), the wheel zooms. Parts are picked and dragged
 * with the left button only, so a pressed wheel over a part never selects or moves it.
 */
export const VIEW_MOUSE = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN };
