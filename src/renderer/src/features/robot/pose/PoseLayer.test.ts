import { Matrix4 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Pose } from '@core/joints';
import { poseMatrix } from '@core/math';
import { PoseLayer } from './PoseLayer';

const pose = (position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): Pose => ({ position, rotation });

/** Something that draws a part: remembers where it was last told the part stands. */
function drawer() {
  const seen: { last: number[] | null; times: number; put(m: Matrix4): void } = {
    last: null,
    times: 0,
    put: (m) => {
      seen.last = m.toArray();
      seen.times++;
    },
  };
  return seen;
}

const close = (got: number[] | null, want: Matrix4) => {
  expect(got).not.toBeNull();
  want.toArray().forEach((n, i) => expect(got![i]).toBeCloseTo(n, 9));
};

describe('where the parts of a view stand', () => {
  it('tells what draws a part where the project has it, as the matrix of its place and turn', () => {
    const layer = new PoseLayer();
    const a = drawer();
    layer.mount('A', a.put);
    expect(a.last).toBeNull();
    layer.stand('A', pose([10, -20, 30], [15, 40, -75]));
    close(a.last, poseMatrix([10, -20, 30], [15, 40, -75]));
  });

  it('asks the view for a frame whenever something is placed', () => {
    const layer = new PoseLayer();
    layer.onChange = vi.fn();
    layer.mount('A', drawer().put);
    layer.stand('A', pose([0, 0, 0]));
    layer.showPoses(new Map([['A', pose([1, 0, 0])]]));
    layer.showMove(new Set(['A']), new Matrix4());
    expect(layer.onChange).toHaveBeenCalledTimes(3);
  });

  it('shows a pose that is tried, for the parts it names, and the project\'s again after', () => {
    const layer = new PoseLayer();
    const [a, b] = [drawer(), drawer()];
    layer.mount('A', a.put);
    layer.mount('B', b.put);
    layer.stand('A', pose([1, 0, 0]));
    layer.stand('B', pose([2, 0, 0]));
    layer.showPoses(new Map([['A', pose([1, 0, 50], [0, 90, 0])]]));
    close(a.last, poseMatrix([1, 0, 50], [0, 90, 0]));
    // A part the pose does not name is not written again.
    expect(b.times).toBe(1);
    layer.showPoses(null);
    close(a.last, poseMatrix([1, 0, 0]));
    expect(b.times).toBe(1);
  });

  it('tells only the parts whose pose is another object than the one shown', () => {
    const layer = new PoseLayer();
    const [a, b, c] = [drawer(), drawer(), drawer()];
    layer.mount('A', a.put);
    layer.mount('B', b.put);
    layer.mount('C', c.put);
    for (const id of ['A', 'B', 'C']) layer.stand(id, pose([0, 0, 0]));
    const still = pose([1, 0, 0]);
    layer.showPoses(new Map([['A', still], ['B', pose([2, 0, 0])]]));
    expect([a.times, b.times, c.times]).toEqual([2, 2, 1]);
    // The next pose keeps A's object, moves B on and takes C in.
    layer.showPoses(new Map([['A', still], ['B', pose([3, 0, 0])], ['C', pose([4, 0, 0])]]));
    expect([a.times, b.times, c.times]).toEqual([2, 3, 2]);
    close(b.last, poseMatrix([3, 0, 0]));
    // A pose that names B no more puts it back where the project has it.
    layer.showPoses(new Map([['A', still], ['C', pose([4, 0, 0])]]));
    expect([a.times, b.times, c.times]).toEqual([2, 4, 3]);
    close(b.last, poseMatrix([0, 0, 0]));
  });

  it('shows the gizmo\'s move on top of where a part stands, for the parts it carries', () => {
    const layer = new PoseLayer();
    const [a, b] = [drawer(), drawer()];
    layer.mount('A', a.put);
    layer.mount('B', b.put);
    layer.stand('A', pose([10, 0, 0], [0, 0, 90]));
    layer.stand('B', pose([20, 0, 0]));
    const by = new Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0, 5);
    layer.showMove(new Set(['A']), by);
    expect(layer.moving).toBe(true);
    close(a.last, by.clone().multiply(poseMatrix([10, 0, 0], [0, 0, 90])));
    expect(b.times).toBe(1);
    layer.showMove(null, null);
    close(a.last, poseMatrix([10, 0, 0], [0, 0, 90]));
    expect(layer.moving).toBe(false);
  });

  it('ends the gizmo\'s move the moment the project has a carried part somewhere else', () => {
    const layer = new PoseLayer();
    const a = drawer();
    const ended = vi.fn();
    layer.mount('A', a.put);
    layer.stand('A', pose([10, 0, 0]));
    layer.showMove(new Set(['A']), new Matrix4().makeTranslation(5, 0, 0), ended);
    // The same place again (the part was renamed, say): the move goes on.
    layer.stand('A', pose([10, 0, 0]));
    expect(ended).not.toHaveBeenCalled();
    close(a.last, poseMatrix([15, 0, 0]));
    // Stored where the gizmo left it: shown there once, not moved twice.
    layer.stand('A', pose([15, 0, 0]));
    expect(ended).toHaveBeenCalledTimes(1);
    expect(layer.moving).toBe(false);
    close(a.last, poseMatrix([15, 0, 0]));
  });

  it('hands a part over to what draws it next — another number in its batch, or by itself — and knows it is the same part', () => {
    const layer = new PoseLayer();
    const [first, next] = [drawer(), drawer()];
    const ended = vi.fn();
    layer.mount('A', first.put);
    layer.stand('A', pose([10, 0, 0]));
    layer.showMove(new Set(['A']), new Matrix4().makeTranslation(5, 0, 0), ended);
    layer.mount('A', next.put);
    // What drew it before lets go afterwards: the part is not lost.
    layer.unmount('A', first.put);
    layer.stand('A', pose([15, 0, 0]));
    expect(ended).toHaveBeenCalledTimes(1);
    close(next.last, poseMatrix([15, 0, 0]));
    expect(first.times).toBe(2);
  });

  it('no longer tells what has let go of a part', () => {
    const layer = new PoseLayer();
    const a = drawer();
    layer.mount('A', a.put);
    layer.stand('A', pose([1, 0, 0]));
    layer.unmount('A', a.put);
    layer.stand('A', pose([2, 0, 0]));
    layer.showPoses(new Map([['A', pose([3, 0, 0])]]));
    expect(a.times).toBe(1);
  });

  it('says where a part stands right now, preview and gizmo included, for what follows it on the screen (brief 186)', () => {
    const layer = new PoseLayer();
    const out = new Matrix4();
    expect(layer.standsOf('U1', out)).toBe(false);
    layer.mount('U1', drawer().put);
    layer.stand('U1', pose([10, 0, 5], [0, 0, 90]));
    expect(layer.standsOf('U1', out)).toBe(true);
    close(out.toArray(), poseMatrix([10, 0, 5], [0, 0, 90]));
    layer.showPoses(new Map([['U1', pose([0, 20, 0])]]));
    layer.standsOf('U1', out);
    close(out.toArray(), poseMatrix([0, 20, 0], [0, 0, 0]));
    const by = new Matrix4().makeTranslation(0, 0, 7);
    layer.showMove(new Set(['U1']), by);
    layer.standsOf('U1', out);
    close(out.toArray(), by.clone().multiply(poseMatrix([0, 20, 0], [0, 0, 0])));
  });
});
