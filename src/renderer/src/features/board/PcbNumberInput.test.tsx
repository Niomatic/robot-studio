import { expect, it, vi } from 'vitest';
import { pcbFromDisplay, pcbInputValue, PCB_UNITS } from '@core/pcbUnits';
import { PcbNumberInput } from './PcbNumberInput';

const edit = vi.hoisted(() => ({ text: '', setText: vi.fn() }));
vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), useEffect: vi.fn(), useRef: () => ({ current: false }), useState: () => [edit.text, edit.setText] }));
function input(value: number | null, text: string, extra: Partial<Parameters<typeof PcbNumberInput>[0]> = {}) {
  edit.text = text; edit.setText.mockClear();
  const onCommit = vi.fn(), element = PcbNumberInput({ value, units: 'mil', onCommit, ...extra });
  return { props: element.props, onCommit };
}

it('never writes a rounded untouched representation and commits edited mils as mm', () => {
  const value = 1.2345678912345678;
  for (const units of PCB_UNITS) {
    const displayed = pcbInputValue(value, units), unchanged = input(value, displayed, { units });
    expect(pcbFromDisplay(Number(displayed), units)).not.toBe(value);
    unchanged.props.onBlur(); expect(unchanged.onCommit).not.toHaveBeenCalled();
  }
  const changed = input(value, '10'); changed.props.onBlur(); expect(changed.onCommit).toHaveBeenCalledExactlyOnceWith(.254);
  expect(changed.props.value).toBe('10');
});

it('converts physical constraints, areas and nullable values without accepting malformed edits', () => {
  const area = input(1, '1', { units: 'in', dimension: 2, min: 0, max: 1000, step: 1 });
  area.props.onBlur(); expect(area.onCommit).toHaveBeenCalledExactlyOnceWith(25.4 ** 2);
  expect(area.props.max).toBe(1000 / 25.4 ** 2); expect(area.props.step).toBe(1 / 25.4 ** 2);
  for (const text of ['', '-', 'Infinity', '0.1', '1000']) {
    const invalid = input(.25, text, { required: true, min: .1, max: 1 }); invalid.props.onBlur();
    expect(invalid.onCommit).not.toHaveBeenCalled(); expect(edit.setText).toHaveBeenCalledWith(pcbInputValue(.25, 'mil'));
  }
  const cleared = input(.25, ''); cleared.props.onBlur(); expect(cleared.onCommit).toHaveBeenCalledExactlyOnceWith(null);
});

it('cancels a dirty edit on Escape before blur can publish it', () => {
  const current = input(.25, '20'), blur = vi.fn(() => current.props.onBlur());
  current.props.onKeyDown({ key: 'Escape', preventDefault: vi.fn(), stopPropagation: vi.fn(), currentTarget: { blur } });
  expect(blur).toHaveBeenCalledOnce(); expect(current.onCommit).not.toHaveBeenCalled();
});
