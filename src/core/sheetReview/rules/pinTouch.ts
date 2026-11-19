import { sheetFindings } from '../../schematicConnect';
import type { SheetRule } from '../types';

/** What the page shows that it is not (brief 150): a pin resting on a pin or a wire it is not joined to, a flagged pin on a net. */
export const pinTouch: SheetRule = {
  id: 'pin.touch',
  title: 'Looks connected, is not',
  what: 'A pin that rests on a pin or a wire it is not connected to, or a pin flagged "not connected" that is on a net.',
  check({ symbols, nets }) {
    return sheetFindings(symbols, nets).map((finding) => ({ rule: this.id, severity: 'error' as const, message: finding.message, at: [finding.x, finding.y] as [number, number], parts: [finding.pin.partId] }));
  },
};
