import type { Manufacturing } from './types';

/**
 * The shop a made part goes to (brief 174): the machine that gives it its shape. A process says how a part is
 * made in general; the shop tells a milled part from a turned one, because they go to different machines and
 * are designed by different rules.
 */
export type Shop = '3d-print' | 'laser-cut' | 'cnc-mill' | 'cnc-turn' | 'cnc' | 'sheet-metal' | 'pcb' | 'other';

/** In the order a workshop is usually walked: the printer first, the board house last. */
export const SHOPS: Shop[] = ['3d-print', 'laser-cut', 'cnc-mill', 'cnc-turn', 'cnc', 'sheet-metal', 'other', 'pcb'];

export const SHOP_INFO: Record<Shop, { label: string; machine: string; what: string }> = {
  '3d-print': { label: '3D printing', machine: 'A 3D printer (FDM)', what: 'Built up layer by layer from filament, from the STL through a slicer.' },
  'laser-cut': { label: 'Laser cutting', machine: 'A laser cutter (or water jet, or a router)', what: 'Cut out of a sheet by its outline, from the DXF.' },
  'cnc-mill': { label: 'CNC milling', machine: 'A milling machine', what: 'Cut from a block or a plate with rotating cutters, from the STEP and the drawing.' },
  'cnc-turn': { label: 'CNC turning', machine: 'A lathe', what: 'Cut from round bar while it turns, from the STEP and the drawing.' },
  cnc: { label: 'CNC machining', machine: 'A milling machine or a lathe', what: 'Cut from stock; its route does not say yet whether it is milled or turned.' },
  'sheet-metal': { label: 'Sheet metal', machine: 'A laser or punch, then a press brake', what: 'Cut flat from sheet, then bent.' },
  other: { label: 'Other processes', machine: 'As its route says', what: 'Made some other way: its route says how.' },
  pcb: { label: 'Circuit board substrate', machine: 'A board house', what: 'Made with its board by a board house, from its fabrication files.' },
};

/** The shop of a made part: its process, and for a machined part the step that gives it its shape. */
export function shopOf(made: Pick<Manufacturing, 'process' | 'steps'>): Shop {
  if (made.process !== 'cnc') return made.process;
  const first = made.steps?.[0]?.op;
  return first === 'mill' ? 'cnc-mill' : first === 'turn' ? 'cnc-turn' : 'cnc';
}
