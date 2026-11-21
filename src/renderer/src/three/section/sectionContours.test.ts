import { describe, expect, it } from 'vitest';
import { BoxGeometry, ExtrudeGeometry, Matrix4, Path, Plane, Shape, Vector3 } from 'three';
import { appendCap } from './sectionContours';

function area(vertices: number[]): number {
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  let sum = 0;
  for (let i = 0; i < vertices.length; i += 9) {
    a.fromArray(vertices, i);
    b.fromArray(vertices, i + 3).sub(a);
    c.fromArray(vertices, i + 6).sub(a);
    sum += b.cross(c).length() / 2;
  }
  return sum;
}

describe('section cap tessellation', () => {
  it('cuts a transformed indexed body on the world plane, excluding tangent sections', () => {
    const box = new BoxGeometry(2, 4, 6);
    const matrix = new Matrix4().makeRotationY(Math.PI / 2).setPosition(20, 0, 50);
    const plane = new Plane(new Vector3(1, 0, 0), -20);
    const cap: number[] = [];
    appendCap(box, matrix, plane, cap);
    expect(area(cap)).toBeCloseTo(8);
    for (let i = 0; i < cap.length; i += 3) expect(cap[i]).toBeCloseTo(20);
    const tangent: number[] = [];
    appendCap(box, matrix, plane.clone().translate(new Vector3(3, 0, 0)), tangent);
    expect(tangent).toEqual([]);
  });

  it('preserves a through-hole in a non-indexed cap in both cut directions', () => {
    const shape = new Shape().moveTo(-5, -4).lineTo(5, -4).lineTo(5, 4).lineTo(-5, 4).lineTo(-5, -4);
    shape.holes.push(new Path().moveTo(-2, -1).lineTo(-2, 1).lineTo(2, 1).lineTo(2, -1).lineTo(-2, -1));
    const geometry = new ExtrudeGeometry(shape, { depth: 4, bevelEnabled: false });
    const plane = new Plane(new Vector3(0, 0, 1), -2);
    for (const flipped of [false, true]) {
      const cap: number[] = [];
      appendCap(geometry, new Matrix4(), flipped ? plane.clone().negate() : plane, cap);
      expect(area(cap)).toBeCloseTo(80 - 8);
    }
  });
});
