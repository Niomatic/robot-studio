import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { PartInstance } from '@core/types';
import { partOfHit } from '@/features/robot/batch/hit';
import type { BuiltMesh } from './build';
import type { Drawn } from './display';
import { InstanceSet } from './instances';

/** A shape of two kinds of material: a 10 mm cube of metal with a 4 mm cube of plastic on top. */
function shape(): { faces: BuiltMesh[]; edges: THREE.BufferGeometry } {
  const body = new THREE.BoxGeometry(10, 10, 10);
  const cap = new THREE.BoxGeometry(4, 4, 4).translate(0, 0, 7);
  for (const g of [body, cap]) {
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
  return { faces: [{ material: 'metal', geometry: body }, { material: 'plastic', geometry: cap }], edges: new THREE.EdgesGeometry(body, 30) };
}

const metal = new THREE.MeshStandardMaterial();
const plastic = new THREE.MeshStandardMaterial();
// The kinds of material this shape has; a view's style has every kind there is.
const style = (edges: THREE.LineBasicMaterial | null, shadows = false): Drawn => ({ faces: { metal, plastic } as unknown as Drawn['faces'], edges, tube: plastic, shadows });

const at = (x: number, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
/** What a ray straight down at (x, y) meets first. */
const below = (set: InstanceSet, x: number, y = 0) => new THREE.Raycaster(new THREE.Vector3(x, y, 1000), new THREE.Vector3(0, 0, -1)).intersectObject(set.object, true)[0];

const meshes = (set: InstanceSet) => set.object.children.filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh);
const lines = (set: InstanceSet) => set.object.children.find((o): o is THREE.LineSegments<THREE.InstancedBufferGeometry, THREE.LineBasicMaterial> => (o as THREE.LineSegments).isLineSegments);

function three(): InstanceSet {
  const { faces, edges } = shape();
  const set = new InstanceSet(faces, edges, 4);
  [0, 100, 200].forEach((x, i) => set.slot(i)(at(x)));
  set.count = 3;
  return set;
}

describe('one shape drawn many times', () => {
  it('is a draw for each kind of material and one for the edges, whatever the number of copies', () => {
    const set = three();
    expect(set.object.children).toHaveLength(3);
    expect(meshes(set).map((m) => m.count)).toEqual([3, 3]);
    expect(lines(set)!.geometry.instanceCount).toBe(3);
    expect(set.count).toBe(3);
  });

  it('keeps where the copies stand once, for all of its draws', () => {
    const set = three();
    const [a, b] = meshes(set);
    expect(b.instanceMatrix).toBe(a.instanceMatrix);
    expect(lines(set)!.geometry.getAttribute('instanceMatrix')).toBe(a.instanceMatrix);
    expect(Array.from(a.instanceMatrix.array.slice(16, 32))).toEqual(at(100).toArray());
  });

  it('tells a hit which copy it is on, by its number', () => {
    const set = three();
    expect(below(set, 0).instanceId).toBe(0);
    expect(below(set, 100).instanceId).toBe(1);
    expect(below(set, 200).instanceId).toBe(2);
    expect(below(set, 50)).toBeUndefined();
    // The fourth number has room but is not drawn: nothing is found there.
    set.slot(3)(at(300));
    expect(below(set, 300)).toBeUndefined();
  });

  it('names the part of a copy that is hit, and of a part drawn by itself', () => {
    const set = three();
    set.object.userData.parts = ['F1', 'F2', 'F3'].map((id) => ({ id }) as PartInstance);
    expect(partOfHit(below(set, 100))).toBe('F2');
    expect(partOfHit({ object: set.object })).toBeUndefined();
    const alone = new THREE.Group();
    alone.userData.part = 'M1';
    const mesh = new THREE.Mesh();
    alone.add(mesh);
    expect(partOfHit({ object: mesh })).toBe('M1');
    expect(partOfHit({ object: new THREE.Mesh() })).toBeUndefined();
  });

  it('finds a copy where it has moved to, and no longer where it was', () => {
    const set = three();
    expect(below(set, 100).instanceId).toBe(1);
    set.slot(1)(at(100, 500));
    expect(below(set, 100)).toBeUndefined();
    expect(below(set, 100, 500).instanceId).toBe(1);
    // Where the set as a whole lies is measured again: the home page frames the robot by it.
    expect(new THREE.Box3().setFromObject(set.object).max.y).toBeCloseTo(505);
  });

  it('gives the same function for a number every time it is asked', () => {
    const set = three();
    expect(set.slot(2)).toBe(set.slot(2));
    expect(set.slot(2)).not.toBe(set.slot(1));
  });

  it('refuses more copies than it has room for', () => {
    const set = three();
    expect(() => (set.count = 5)).toThrow(/room for 4/);
    set.count = 4;
    expect(set.count).toBe(4);
  });

  it('is not drawn until it is dressed, and changes its look without being built again', () => {
    const set = three();
    expect(meshes(set).every((m) => (m.material as THREE.Material).visible === false)).toBe(true);
    expect(lines(set)!.visible).toBe(false);
    const edge = new THREE.LineBasicMaterial({ color: 0x123456, transparent: true, opacity: 0.6 });
    set.dress(style(edge));
    expect(meshes(set).map((m) => m.material)).toEqual([metal, plastic]);
    expect(meshes(set).map((m) => [m.castShadow, m.receiveShadow])).toEqual([[false, false], [false, false]]);
    const drawn = lines(set)!.material;
    // The edges are the same lines told to stand where each copy stands.
    expect([drawn.color.getHex(), drawn.opacity, drawn.transparent, drawn.defines]).toEqual([0x123456, 0.6, true, { USE_INSTANCING: '' }]);
    expect(lines(set)!.visible).toBe(true);
    set.dress(style(edge));
    expect(lines(set)!.material).toBe(drawn);
    set.dress(style(null, true));
    expect(lines(set)!.visible).toBe(false);
    expect(meshes(set).map((m) => [m.castShadow, m.receiveShadow])).toEqual([[true, true], [true, true]]);
  });

  it('leaves the lines out of picking and of measuring the robot', () => {
    const { faces, edges } = shape();
    const set = new InstanceSet(faces, edges, 2);
    set.slot(0)(at(1000));
    set.count = 1;
    const hits = new THREE.Raycaster(new THREE.Vector3(1005, 0, 1000), new THREE.Vector3(0, 0, -1)).intersectObject(set.object, true);
    expect(hits.every((h) => (h.object as THREE.InstancedMesh).isInstancedMesh)).toBe(true);
    const box = new THREE.Box3().setFromObject(set.object);
    expect([box.min.x, box.max.x]).toEqual([995, 1005]);
  });

  it('draws no lines for a shape without edges or without faces', () => {
    const { faces } = shape();
    expect(lines(new InstanceSet(faces, null, 2))).toBeUndefined();
    expect(lines(new InstanceSet(faces, new THREE.BufferGeometry(), 2))).toBeUndefined();
    expect(new InstanceSet([], shape().edges, 2).object.children).toHaveLength(0);
  });

  it('frees what is its own and leaves the shape to the other sets that draw it', () => {
    const { faces, edges } = shape();
    const position = edges.getAttribute('position');
    const set = new InstanceSet(faces, edges, 2);
    set.dispose();
    expect(edges.getAttribute('position')).toBe(position);
    // Still whole afterwards: an effect that is run twice (React's strict mode) disposes a set it goes on to use.
    expect(lines(set)!.geometry.getAttribute('position')).toBe(position);
    set.slot(0)(at(0));
    set.count = 1;
    expect(below(set, 0).instanceId).toBe(0);
  });
});
