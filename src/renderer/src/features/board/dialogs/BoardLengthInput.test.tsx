import { expect, it, vi } from 'vitest';
import { pcbInputValue } from '@core/pcbUnits';
import { BoardLengthInput } from './BoardLengthInput';

const memory = vi.hoisted(() => ({ edit: null as unknown }));
vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), useState: () => [memory.edit, (value: unknown) => { memory.edit = value; }] }));
const event = (value: string, number = Number(value)) => ({ target: { value, valueAsNumber: number } });

it('does not write untouched converted values on change, blur or a unit switch', () => {
  memory.edit = null; const change = vi.fn(), input = BoardLengthInput({ value: .4, units: 'mil', change });
  input.props.onChange(event(pcbInputValue(.4, 'mil'))); input.props.onBlur({});
  expect(change).not.toHaveBeenCalled();
  const inches = BoardLengthInput({ value: .4, units: 'in', change });
  expect(inches.props.value).toBe(pcbInputValue(.4, 'in')); expect(change).not.toHaveBeenCalled();
});

it('keeps a partially typed decimal while updating the form in canonical mm before Apply', () => {
  memory.edit = null; const change = vi.fn();
  BoardLengthInput({ value: .4, units: 'mil', change }).props.onChange(event('1.', 1));
  expect(change).toHaveBeenLastCalledWith(.0254);
  const partial = BoardLengthInput({ value: .0254, units: 'mil', change }); expect(partial.props.value).toBe('1.');
  partial.props.onChange(event('1.5', 1.5)); expect(change).toHaveBeenLastCalledWith(.038099999999999995);
  const changed = BoardLengthInput({ value: .038099999999999995, units: 'mil', change }); expect(changed.props.value).toBe('1.5');
  changed.props.onChange(event('', NaN)); expect(change).toHaveBeenLastCalledWith(NaN);
  const blank = BoardLengthInput({ value: NaN, units: 'mil', change }); expect(blank.props.value).toBe('');
  const count = change.mock.calls.length; blank.props.onBlur({}); expect(change).toHaveBeenCalledTimes(count);
});
