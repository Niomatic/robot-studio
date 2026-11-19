import { describe, expect, it } from 'vitest';
import { projectThumbnailEdges } from './thumbnailProjection';

describe('part thumbnail projection', () => {
  it('keeps each recorded segment, centers it and fits its complete projected bounds', () => {
    const edges = new Float32Array([100, -50, 0, 200, -50, 0, 200, -50, 0, 200, -50, 80]);
    const path = projectThumbnailEdges(edges)!;
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path.match(/L/g)).toHaveLength(2);
    const values = path.match(/-?\d+\.\d+/g)!.map(Number);
    const xs = values.filter((_, i) => i % 2 === 0), ys = values.filter((_, i) => i % 2 === 1);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...xs)).toBeLessThanOrEqual(160);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(12);
    expect(Math.max(...ys)).toBeLessThanOrEqual(98);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(90);
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(55);
    expect(projectThumbnailEdges(Float32Array.from(edges, n => n * 3))).toBe(path);
  });

  it('handles a flat edge and refuses degenerate, incomplete, nonfinite or oversized data', () => {
    expect(projectThumbnailEdges(new Float32Array([0, 0, 0, 0, 0, 10]))).toBe('M90.00 98.00L90.00 12.00');
    for (const input of [[], [1, 1, 1, 1, 1, 1], [0, 1, 2], [0, 0, 0, Infinity, 0, 0], new Float32Array(72_006)]) {
      expect(projectThumbnailEdges(input)).toBeNull();
    }
  });
});
