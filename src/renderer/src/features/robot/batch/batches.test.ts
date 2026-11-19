import { describe, expect, it } from 'vitest';
import type { ModuleDef, PartInstance } from '@core/types';
import type { PartLook } from '@/three/display';
import { batched, resettle, roomFor, type Shown } from './batches';

const def = (id: string) => ({ id, name: id }) as unknown as ModuleDef;
const part = (id: string, moduleId: string, more: Partial<PartInstance> = {}) => ({ id, moduleId, position: [0, 0, 0], rotation: [0, 0, 0], ...more }) as PartInstance;

const SCREW = def('screw');
const SERVO = def('servo');
const PLATE = def('plate');

const shown = (p: PartInstance, d: ModuleDef, look: PartLook = 'normal'): Shown => ({ part: p, def: d, look });
const nobody = () => false;

describe('parts drawn together', () => {
  it('makes one batch of every module with one look, however many parts there are', () => {
    const parts = Array.from({ length: 300 }, (_, i) => shown(part(`F${i}`, 'screw'), SCREW));
    const { alone, batches } = batched([...parts, shown(part('M1', 'servo'), SERVO), shown(part('M2', 'servo'), SERVO), shown(part('P1', 'plate'), PLATE)], nobody);
    expect(alone).toEqual([]);
    expect(batches.map((b) => [b.key, b.parts.length])).toEqual([['screw|normal', 300], ['servo|normal', 2], ['plate|normal', 1]]);
  });

  it('keeps parts of one module that look different apart, and the view\'s order within each', () => {
    const [a, b, c, d] = ['F1', 'F2', 'F3', 'F4'].map((id) => part(id, 'screw'));
    const { batches } = batched([shown(a, SCREW), shown(b, SCREW, 'selected'), shown(c, SCREW), shown(d, SCREW, 'ghost')], nobody);
    expect(batches.map((x) => [x.key, x.look, x.parts.map((p) => p.id)])).toEqual([
      ['screw|normal', 'normal', ['F1', 'F3']],
      ['screw|selected', 'selected', ['F2']],
      ['screw|ghost', 'ghost', ['F4']],
    ]);
  });

  it('draws by itself what is asked to be, and leaves it out of the batches', () => {
    const { alone, batches } = batched([shown(part('F1', 'screw'), SCREW), shown(part('F2', 'screw'), SCREW, 'selected'), shown(part('F3', 'screw'), SCREW)], ({ part: p }) => p.id === 'F2');
    expect(alone.map((x) => x.part.id)).toEqual(['F2']);
    expect(batches.map((x) => x.parts.map((p) => p.id))).toEqual([['F1', 'F3']]);
  });

  it('puts the hidden parts of a module in one batch that is not drawn, whatever their look', () => {
    const { batches } = batched(
      [shown(part('F1', 'screw'), SCREW), shown(part('F2', 'screw', { visible: false }), SCREW), shown(part('F3', 'screw', { visible: false }), SCREW, 'selected'), shown(part('F4', 'screw', { visible: true }), SCREW)],
      nobody,
    );
    expect(batches.map((x) => [x.key, x.hidden, x.parts.map((p) => p.id)])).toEqual([
      ['screw|normal', false, ['F1', 'F4']],
      ['screw|hidden', true, ['F2', 'F3']],
    ]);
  });

  it('gives a batch nothing changed in the same parts in the same places, so it is left alone', () => {
    const parts = ['F1', 'F2', 'F3'].map((id) => part(id, 'screw'));
    const servo = part('M1', 'servo');
    const before = batched([...parts.map((p) => shown(p, SCREW)), shown(servo, SERVO)], nobody);
    const after = batched([...parts.map((p) => shown(p, SCREW)), shown(servo, SERVO, 'selected')], nobody);
    expect(after.batches[0].key).toBe(before.batches[0].key);
    expect(after.batches[0].parts.every((p, i) => p === before.batches[0].parts[i])).toBe(true);
    expect(after.batches[1].key).not.toBe(before.batches[1].key);
  });

  it('takes a module by its id: two objects that say the same module are one batch', () => {
    const { batches } = batched([shown(part('F1', 'screw'), SCREW), shown(part('F2', 'screw'), def('screw'))], nobody);
    expect(batches.map((b) => [b.key, b.def, b.parts.length])).toEqual([['screw|normal', SCREW, 2]]);
  });

  it('has keys that tell every batch of a view apart', () => {
    const { batches } = batched([shown(part('F1', 'screw'), SCREW), shown(part('F2', 'screw'), SCREW, 'faded'), shown(part('F3', 'screw', { visible: false }), SCREW), shown(part('M1', 'servo'), SERVO)], nobody);
    expect(new Set(batches.map((b) => b.key)).size).toBe(batches.length);
  });
});

/** What a batch was told to do, as words. */
function told(before: PartInstance[], after: PartInstance[]): string[] {
  const log: string[] = [];
  resettle(before, after, {
    take: (slot, p) => log.push(`take ${slot} ${p.id}`),
    stand: (slot, p) => log.push(`stand ${slot} ${p.id}`),
    leave: (slot, p) => log.push(`leave ${slot} ${p.id}`),
  });
  return log;
}

describe('the numbers of a batch when its parts change', () => {
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map((id) => part(id, 'screw'));

  it('gives every part of a new batch its number and its place', () => {
    expect(told([], [a, b])).toEqual(['take 0 A', 'stand 0 A', 'take 1 B', 'stand 1 B']);
  });

  it('does nothing when nothing changed', () => {
    expect(told([a, b, c], [a, b, c])).toEqual([]);
  });

  it('only places a part the project moved', () => {
    const moved = { ...b, position: [5, 0, 0] } as PartInstance;
    expect(told([a, b, c], [a, moved, c])).toEqual(['stand 1 B']);
    const turned = { ...c, rotation: [0, 0, 90] } as PartInstance;
    expect(told([a, b, c], [a, b, turned])).toEqual(['stand 2 C']);
    // Another object of the same part standing where it stood — a rename, a new look — is nothing to the batch.
    expect(told([a, b, c], [a, { ...b, name: 'x' } as PartInstance, c])).toEqual([]);
  });

  it('moves the parts behind one that left a number down, and lets go of the one that left last', () => {
    // B was picked and is drawn by itself now: C and D take the numbers before theirs.
    expect(told([a, b, c, d], [a, c, d])).toEqual(['take 1 C', 'stand 1 C', 'take 2 D', 'stand 2 D', 'leave 1 B', 'leave 2 C', 'leave 3 D']);
  });

  it('makes room for a part that came back in the middle', () => {
    expect(told([a, c], [a, b, c])).toEqual(['take 1 B', 'stand 1 B', 'take 2 C', 'stand 2 C', 'leave 1 C']);
  });

  it('lets every part go when the batch is empty', () => {
    expect(told([a, b], [])).toEqual(['leave 0 A', 'leave 1 B']);
  });
});

describe('room for copies', () => {
  it('is the next power of two, and at least one', () => {
    expect([0, 1, 2, 3, 4, 5, 64, 65, 1000].map(roomFor)).toEqual([1, 1, 2, 4, 4, 8, 64, 128, 1024]);
  });
});
