import { describe, expect, it } from 'vitest';
import type { Issue } from '@core/types';
import { sheetMarks } from './SheetMarks';
import type { NetView, Sym } from './wiringModel';

const sym = (id: string, x: number) => ({ part: { id }, x, y: 0, layout: { body: { x0: 0, y0: 0, x1: 100, y1: 80 } } }) as unknown as Sym;
const net = (name: string, x: number, y: number) => ({ net: { id: name, name }, ends: [{ x, y }] }) as unknown as NetView;

describe('what is wrong on a sheet, where', () => {
  it('marks a net once at its first pin, a part at its corner, a finding at its pin, and leaves out what is not electrical', () => {
    const issues: Issue[] = [
      { severity: 'warning', code: 'net.multiple_sources', message: 'Two supplies', net: '+3V3', parts: ['U1', 'U2'] },
      { severity: 'warning', code: 'part.no_ground', message: 'No ground', parts: ['U2'] },
      { severity: 'error', code: 'module.missing', message: 'Missing', parts: ['U2'] },
      { severity: 'error', code: 'assembly.interference', message: 'Clash', parts: ['U1'] },
      { severity: 'info', code: 'part.unpowered', message: 'USB', parts: ['U1'] },
    ];
    const marks = sheetMarks([sym('U1', 0), sym('U2', 300)], [net('+3V3', 40, 60)], [{ code: 'sch.looks_connected', pin: { partId: 'U1', pinId: 'A' }, x: 10, y: 20, message: 'Looks joined' }], issues);
    expect(marks.map((mark) => [mark.key, mark.x, mark.y, mark.severity, mark.messages])).toEqual([
      ['sch.looks_connected:U1.A', 10, 20, 'warning', ['Looks joined']],
      ['net:+3V3', 40, 60, 'warning', ['Two supplies']],
      ['part:U2', 400, 0, 'error', ['No ground', 'Missing']],
    ]);
  });

  it('marks a violation of KiCad\'s rule check at each of its pins on this sheet, else at its parts; never an excluded one', () => {
    const withPins = { ...sym('U1', 0), layout: { body: { x0: 0, y0: 0, x1: 100, y1: 80 }, byId: { VCC: { x: -20, y: 40 } } } } as unknown as Sym;
    const marks = sheetMarks([withPins, sym('U2', 300)], [], [], [], [
      { id: '1', rule: 'pin_not_connected', severity: 'error', message: 'Pin not connected', excluded: false, parts: ['U1'], nets: [], pins: [{ partId: 'U1', pinId: 'VCC' }] },
      { id: '2', rule: 'duplicate_reference', severity: 'warning', message: 'Repeated', excluded: false, parts: ['U2'], nets: [], pins: [] },
      { id: '3', rule: 'pin_not_connected', severity: 'error', message: 'Excluded', excluded: true, parts: ['U2'], nets: [], pins: [] },
    ]);
    expect(marks.map((mark) => [mark.key, mark.x, mark.y, mark.severity])).toEqual([['pin:U1.VCC', -20, 40, 'error'], ['part:U2', 400, 0, 'warning']]);
    expect(marks[0].messages[0]).toBe('KiCad · Pin not connected: Pin not connected');
  });
});

