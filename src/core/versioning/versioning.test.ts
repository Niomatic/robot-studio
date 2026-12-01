import { expect, it } from 'vitest';
import { areaTotals, versionArea } from './areas';
import { layoutGraph } from './graph';

it('groups package paths by engineering area', () => {
  expect(versionArea('mechanical/assembly.json')).toBe('mechanical');
  expect(versionArea('custom/custom.arm.json')).toBe('mechanical');
  expect(versionArea('custom/board.PCB1.json')).toBe('electronics');
  expect(versionArea('assets/models/arm.step')).toBe('mechanical');
  expect(versionArea('assets/cover.png')).toBe('project');
  expect(versionArea('electrical/pcb/board.json')).toBe('electronics');
  expect(versionArea('electrical/schematic/pictures/part-U1.webp')).toBe('electronics');
  expect(versionArea('code/U1/main.ino')).toBe('code');
  expect(versionArea('controls/controls.json')).toBe('code');
  expect(versionArea('ai/models/walk/policy.onnx')).toBe('ai');
  expect(versionArea('library/servos/servo.mg996r.json')).toBe('library');
  expect(versionArea('project.rsproj')).toBe('project');
  expect(areaTotals([
    { path: 'code/U1/main.ino', added: 4, deleted: 1 },
    { path: 'mechanical/mates.json', added: 2 },
    { path: 'code/U1/gait.h' },
  ])).toEqual([
    { area: 'mechanical', files: 1, added: 2, deleted: 0 },
    { area: 'code', files: 2, added: 4, deleted: 1 },
  ]);
});

it('lays out branches, a fork and a merge in lanes', () => {
  // M merges F (a side branch) into C; T is the tip of another branch forked from B.
  const rows = layoutGraph([
    { id: 'T', parents: ['B'] },
    { id: 'M', parents: ['C', 'F'] },
    { id: 'F', parents: ['B'] },
    { id: 'C', parents: ['B'] },
    { id: 'B', parents: ['A'] },
    { id: 'A', parents: [] },
  ]);
  expect(rows.map((row) => row.lane)).toEqual([0, 1, 2, 1, 0, 0]);
  // The merge opens a lane for F from M's dot, and T's lane runs past it.
  expect(rows[1].segments).toEqual(expect.arrayContaining([
    { from: 0, to: 0, upper: true, color: 0 },
    { from: 1, to: 2, upper: false, color: 2 },
  ]));
  expect(rows[1].segments.some((segment) => !segment.upper && segment.from === 2 && segment.to === 2)).toBe(false);
  // B gathers the three lines that wait for it.
  expect(rows[4].segments.filter((segment) => segment.upper && segment.to === 0).map((segment) => segment.from).sort()).toEqual([0, 1, 2]);
  expect(rows[4].width).toBe(3);
  // The root ends its lane: nothing runs below it.
  expect(rows[5].segments.filter((segment) => !segment.upper)).toEqual([]);
  expect(rows[0].color).not.toBe(rows[1].color);
});
