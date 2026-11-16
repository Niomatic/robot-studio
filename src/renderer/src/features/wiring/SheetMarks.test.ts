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
});
