import { describe, expect, it } from 'vitest';
import { clonePlain, shared } from './share';

describe('shared', () => {
  it('gives back the old value when nothing differs', () => {
    const prev = { name: 'H1', parts: [{ id: 'U1', position: [0, 0, 0] }], nets: [] };
    const next = JSON.parse(JSON.stringify(prev));
    expect(shared(prev, next)).toBe(prev);
  });

  it('keeps the objects that did not change and says the same as the new value', () => {
    const prev = { updatedAt: 'a', parts: [{ id: 'U1', position: [0, 0, 0] }, { id: 'U2', position: [1, 2, 3] }], mates: [{ id: 'MT1', a: 'U1' }] };
    const next = { updatedAt: 'b', parts: [{ id: 'U1', position: [0, 0, 0] }, { id: 'U2', position: [1, 2, 4] }], mates: [{ id: 'MT1', a: 'U1' }] };
    const out = shared(prev, next);
    expect(out).toEqual(next);
    expect(out).not.toBe(prev);
    expect(out.parts).not.toBe(prev.parts);
    expect(out.parts[0]).toBe(prev.parts[0]);
    expect(out.parts[1]).not.toBe(prev.parts[1]);
    expect(out.mates).toBe(prev.mates);
  });

  it('finds a part by its id when the list was added to at the front or reordered', () => {
    const prev = { parts: [{ id: 'A', n: 1 }, { id: 'B', n: 2 }] };
    const next = { parts: [{ id: 'C', n: 3 }, { id: 'B', n: 2 }, { id: 'A', n: 1 }] };
    const out = shared(prev, next);
    expect(out).toEqual(next);
    expect(out.parts[1]).toBe(prev.parts[1]);
    expect(out.parts[2]).toBe(prev.parts[0]);
  });

  it('does not take a reordered list for the old one', () => {
    const prev = [{ id: 'A' }, { id: 'B' }];
    const out = shared(prev, [{ id: 'B' }, { id: 'A' }]);
    expect(out).not.toBe(prev);
    expect(out.map((x) => x.id)).toEqual(['B', 'A']);
  });

  it('sees a key that was added, removed or set to undefined', () => {
    const prev = { a: 1, b: { c: 2 } };
    expect(shared(prev, { a: 1 })).toEqual({ a: 1 });
    expect(shared(prev, { a: 1, b: { c: 2 }, d: undefined })).not.toBe(prev);
    expect(shared({ a: undefined }, { b: undefined })).toEqual({ b: undefined });
    expect(Object.keys(shared({ a: undefined }, { b: undefined }))).toEqual(['b']);
  });

  it('never takes a list for an object or the other way round, and passes values that are not plain data through', () => {
    expect(shared({ 0: 'x' }, ['x'])).toEqual(['x']);
    expect(shared(['x'], { 0: 'x' })).toEqual({ 0: 'x' });
    expect(shared(null, { a: 1 })).toEqual({ a: 1 });
    expect(shared({ a: 1 }, null)).toBeNull();
    expect(shared([1, 2], [1, 2, 3])).toEqual([1, 2, 3]);
  });

  it('says exactly what the new value says: a zero keeps its sign', () => {
    const prev = { axis: [0, 0, -1], at: { x: -0 } };
    const out = shared(prev, { axis: [-0, 0, -1], at: { x: 0 } });
    expect(Object.is(out.axis[0], -0)).toBe(true);
    expect(Object.is(out.at.x, 0)).toBe(true);
    expect(out).not.toBe(prev);
    expect(shared(prev, { axis: [0, 0, -1], at: { x: -0 } })).toBe(prev);
  });

  it('leaves both values as they were', () => {
    const prev = Object.freeze({ parts: Object.freeze([Object.freeze({ id: 'A', n: 1 })]) });
    const next = Object.freeze({ parts: Object.freeze([Object.freeze({ id: 'A', n: 2 })]) });
    expect(shared(prev, next)).toEqual({ parts: [{ id: 'A', n: 2 }] });
  });
});

describe('clonePlain', () => {
  it('copies plain data whole, sharing nothing with the original', () => {
    const value = { name: 'H1', parts: [{ id: 'U1', position: [0, -0, 3], visible: undefined, note: null }], nested: { deep: [[1, 2], [3]] } };
    const copy = clonePlain(value);
    expect(copy).toEqual(value);
    expect(Object.is(copy.parts[0].position[1], -0)).toBe(true);
    expect('visible' in copy.parts[0]).toBe(true);
    expect(copy.parts).not.toBe(value.parts);
    expect(copy.parts[0].position).not.toBe(value.parts[0].position);
    copy.nested.deep[0].push(9);
    expect(value.nested.deep[0]).toEqual([1, 2]);
  });

  it('unties two places that held the same object', () => {
    const at = [1, 2, 3];
    const copy = clonePlain({ a: { position: at }, b: { position: at } });
    copy.a.position[0] = 7;
    expect(copy.b.position[0]).toBe(1);
  });

  it('copies what is not plain data as structuredClone would', () => {
    const when = new Date(0);
    const copy = clonePlain({ when, bytes: new Uint8Array([1, 2]) });
    expect(copy.when).toEqual(when);
    expect(copy.when).not.toBe(when);
    expect([...copy.bytes]).toEqual([1, 2]);
  });
});
