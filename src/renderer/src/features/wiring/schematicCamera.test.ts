import { expect, it } from 'vitest';
import { frameSchematic } from './schematicCamera';

it('opens a large saved H1 at readable scale, while Fit intentionally frames the complete sheet', () => {
  const box = { x0: -30, y0: 0, x1: 2150, y1: 1070 };
  const viewport = { width: 1280, height: 580, left: 220, right: 24 };
  const read = frameSchematic(box, viewport, 'read');
  const fit = frameSchematic(box, viewport, 'fit');
  expect(read.k).toBe(0.9);
  expect(read.x + box.x0 * read.k).toBe(viewport.left);
  expect(fit.k).toBeLessThan(0.5);
  expect(fit.x + box.x0 * fit.k).toBeGreaterThanOrEqual(viewport.left);
  expect(fit.x + box.x1 * fit.k).toBeLessThanOrEqual(viewport.width - viewport.right);
  const tall = frameSchematic({ x0: 0, y0: 0, x1: 1000, y1: 10000 }, viewport, 'fit');
  expect(tall.k).toBeLessThan(0.2);
  expect(tall.y + 10000 * tall.k).toBeLessThanOrEqual(viewport.height - 88);
});

it('centres a chosen component at readable scale clear of both navigation and details', () => {
  const box = { x0: 1700, y0: 800, x1: 1960, y1: 1100 };
  const viewport = { width: 1280, height: 580, left: 220, right: 350 };
  const view = frameSchematic(box, viewport, 'focus', 0.3);
  expect(view.k).toBe(1);
  expect(view.x + (box.x0 + box.x1) / 2).toBe((viewport.left + viewport.width - viewport.right) / 2);
  expect(Object.values(frameSchematic(box, { width: 0, height: 0, left: 200, right: 400 }, 'fit')).every(Number.isFinite)).toBe(true);
});
