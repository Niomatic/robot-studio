import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '../commands';
import { createProject, makeLookup, normalizeProject } from '../project';
import type { Topology } from '../solid';
import { buildTemplateModule } from '../templates';
import type { FeatureTolerance, Project } from '../types';
import { boresOf, toleranceOf, unmatched } from './bores';
import { drawingIssues } from './checks';
import { marksDxf } from './dxf';
import { hatchLines, loopOf } from './hatch';
import { describeGroup, holeGroups } from './holes';
import { layoutViews } from './layout';
import { notFlat, outlineDxf } from './outline';
import { sheetPdf } from './pdf';
import { sheetSvg } from './svg';
import { fitText, textWidth, wrapText } from './text';
import type { CylinderFace, Sheet } from './types';
import { mainFrame, sectionAt, viewRequests } from './views';

const face = (over: Partial<CylinderFace>): CylinderFace => ({ center: [0, 0, 0], axis: [0, 0, 1], radius: 4, hole: true, from: -5, to: 5, sweep: 1, closed: [false, false], ...over });

describe('drawing: bores from cylindrical faces', () => {
  it('adds up the faces on one axis, and leaves out what does not go all the way round', () => {
    const bores = boresOf([
      // a through hole in two halves, the second found with its axis the other way round
      face({ sweep: 0.5 }),
      face({ sweep: 0.5, axis: [0, 0, -1] }),
      // a blind hole, closed at its lower end
      face({ center: [20, 0, 2], radius: 2, from: -3, to: 3, closed: [true, false] }),
      // a fillet and a boss
      face({ center: [30, 30, 0], radius: 5, sweep: 0.25, closed: undefined }),
      face({ center: [-20, 0, 0], radius: 6, hole: false, closed: undefined }),
    ]);
    expect(bores).toEqual([
      { kind: 'hole', diameter: 8, axis: [0, 0, 1], center: [0, 0, 0], length: 10, through: true },
      { kind: 'hole', diameter: 4, axis: [0, 0, 1], center: [20, 0, 2], length: 6, through: false },
      { kind: 'shaft', diameter: 12, axis: [0, 0, 1], center: [-20, 0, 0], length: 10, through: false },
    ]);
  });

  it('takes a hole that crosses empty space as one hole, and two holes that face each other as two', () => {
    const crossingASlot = boresOf([face({ center: [0, 0, 10], from: -2, to: 2 }), face({ center: [0, 0, -10], from: -2, to: 2 })]);
    expect(crossingASlot).toMatchObject([{ length: 24, center: [0, 0, 0], through: true }]);
    const backToBack = boresOf([face({ center: [0, 0, 10], from: -2, to: 2, closed: [true, false] }), face({ center: [0, 0, -10], from: -2, to: 2, closed: [false, true] })]);
    expect(backToBack.map((b) => [b.length, b.through])).toEqual([[4, false], [4, false]]);
  });

  it('finds the tolerance of a bore: the one that names it by a point before the one for its diameter', () => {
    const [a, b] = boresOf([face({}), face({ center: [30, 0, 0] })]);
    const all: FeatureTolerance = { feature: 'hole', diameter: 8, fit: 'H11' };
    const one: FeatureTolerance = { feature: 'hole', diameter: 8, near: [30, 0, 40], fit: 'H7' };
    const none: FeatureTolerance = { feature: 'hole', diameter: 5, fit: 'H7' };
    const off: FeatureTolerance = { feature: 'hole', diameter: 8, near: [31, 0, 0], fit: 'H7' };
    expect(toleranceOf(a, [all, one])).toBe(all);
    expect(toleranceOf(b, [all, one])).toBe(one);
    expect(unmatched([a, b], [all, one, none, off, { feature: 'shaft', diameter: 8, fit: 'h6' }]).map((t) => t.fit)).toEqual(['H7', 'H7', 'h6']);
  });
});

describe('drawing: the table of holes', () => {
  const bounds = { min: [-30, -20, 0] as [number, number, number], max: [30, 20, 10] as [number, number, number] };
  const frame = mainFrame(bounds);
  const views = viewRequests(frame, 'first', 0).slice(0, 3);

  it('groups holes by the view that shows them as circles, tags them and measures from the lower-left corner', () => {
    const bores = boresOf([face({ center: [10, 5, 5] }), face({ center: [-10, 5, 5] }), face({ center: [0, -10, 7], radius: 2, from: -3, to: 3, closed: [true, false] }), face({ center: [0, 0, 5], axis: [1, 0, 0], radius: 1.5, from: -30, to: 30 }), face({ center: [0, 0, 5], axis: [0.6, 0.8, 0], radius: 1 })]);
    const { groups, oblique } = holeGroups(bores, views, bounds, { process: 'cnc', tolerance: 'm', tolerances: [{ feature: 'hole', diameter: 8, fit: 'H7', ra_um: 1.6 }] });
    expect(groups.map((g) => [g.tag, g.view, describeGroup(g), g.basis])).toEqual([
      ['A', 'main', 'Ø4 × 6 deep', 'ISO 2768-m'],
      ['B', 'main', '2× Ø8 H7 (+0.015 / 0) through · Ra 1.6', 'H7'],
      ['C', 'side', 'Ø3 through', 'ISO 2768-m'],
    ]);
    expect(groups[1].places.map((p) => [p.tag, p.x, p.y])).toEqual([['B1', 20, 25], ['B2', 40, 25]]);
    expect(groups[0].limits).toEqual({ upper: 0.1, lower: -0.1 });
    expect(oblique.map((b) => b.diameter)).toEqual([2]);
  });

  it('says nothing about limits where no class is set', () => {
    const { groups } = holeGroups(boresOf([face({})]), views, bounds, { process: 'cnc' });
    expect(groups[0]).toMatchObject({ limits: null, basis: null });
  });
});

describe('drawing: views and their places', () => {
  const plate = { min: [-30, -20, 0] as [number, number, number], max: [30, 20, 10] as [number, number, number] };
  const none: Topology = { faces: [], edges: [], faceRanges: [], edgeRanges: [], indices: 0 };
  /** A round hole through Y at x = 12, z = 3, as the kernel's topology gives it. */
  const drilledAcross: Topology = {
    ...none,
    faces: [{ kind: 'cylinder', center: [12, 0, 3], axis: [0, 1, 0], radius: 2, hole: true, area_mm2: 2 * Math.PI * 2 * 40 }],
    edges: [{ kind: 'circle', center: [12, -20, 3], radius: 2, length_mm: 4 * Math.PI, start: [14, -20, 3], end: [14, -20, 3] }],
  };

  it('looks at a plate face on, and along its holes when it has some', () => {
    expect(mainFrame(plate).w).toEqual([0, 0, 1]);
    expect(mainFrame(plate, drilledAcross).w).toEqual([0, -1, 0]);
    expect(mainFrame({ min: [0, 0, 0], max: [5, 60, 80] }).w).toEqual([1, 0, 0]);
  });

  it('cuts the section through a hole, or through the middle', () => {
    const frame = mainFrame(plate, drilledAcross);
    expect(sectionAt(frame, plate, drilledAcross)).toBe(3);
    expect(sectionAt(frame, plate, none)).toBe(5);
  });

  it('draws the side view from the left in first-angle projection and from the right in third-angle', () => {
    const frame = mainFrame(plate);
    const side = (p: 'first' | 'third') => viewRequests(frame, p, 0).find((v) => v.id === 'side')!;
    expect(side('first')).toMatchObject({ out: [-1, 0, 0], right: [0, 0, 1] });
    expect(side('third')).toMatchObject({ out: [1, 0, 0], right: [0, 0, -1] });
  });

  it('puts the plan under the main view in first-angle and over it in third-angle, at the largest scale that fits', () => {
    const first = layoutViews([60, 40, 10], 'first');
    const third = layoutViews([60, 40, 10], 'third');
    expect(first.scale).toBe(2);
    expect(first.at.plan[1]).toBeLessThan(first.at.main[1]);
    expect(third.at.plan[1]).toBeGreaterThan(third.at.main[1]);
    expect(first.at.side[0]).toBeGreaterThan(first.at.main[0] + 120);
    expect(layoutViews([242, 212, 4], 'first').scale).toBe(0.5);
    expect(layoutViews([9000, 4000, 100], 'first').scale).toBe(0.02);
  });
});

describe('drawing: hatching', () => {
  it('joins the edges of an outline into a loop and hatches what is inside an odd number of loops', () => {
    const outer = loopOf([{ kind: 'line', a: [0, 0], b: [20, 0] }, { kind: 'line', a: [20, 20], b: [20, 0] }, { kind: 'line', a: [20, 20], b: [0, 20] }, { kind: 'line', a: [0, 20], b: [0, 0] }]);
    expect(outer).toHaveLength(5);
    const hole = loopOf([{ kind: 'arc', c: [10, 10], r: 5, from: 0, to: 360 }]);
    const lines = hatchLines([outer, hole], 2);
    const length = lines.reduce((sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    // Lines a distance d apart cover an area with area / d of length.
    expect(length).toBeCloseTo((400 - Math.PI * 25) / 2, -1);
    for (const [a, b] of lines) expect(Math.hypot((a[0] + b[0]) / 2 - 10, (a[1] + b[1]) / 2 - 10)).toBeGreaterThan(4.9);
  });
});

describe('drawing: text', () => {
  it('measures, cuts and breaks text by the widths of Helvetica', () => {
    expect(textWidth('0000', 10)).toBeCloseTo(22.24);
    expect(textWidth('Ø8 H7', 2.5)).toBeGreaterThan(textWidth('8 H7', 2.5));
    expect(fitText('Coxa bracket', 100, 3)).toBe('Coxa bracket');
    expect(fitText('A very long name of a part', 20, 3)).toMatch(/…$/);
    expect(wrapText('one two three four', 12, 3)).toEqual(['one two', 'three', 'four']);
  });
});

describe('drawing: the files', () => {
  const sheet: Sheet = {
    width: 420,
    height: 297,
    marks: [
      { kind: 'line', a: [10, 10], b: [50, 10], stroke: 'visible' },
      { kind: 'arc', c: [30, 30], r: 5, from: 0, to: 360, stroke: 'visible' },
      { kind: 'arc', c: [30, 30], r: 8, from: 0, to: 90, stroke: 'hidden' },
      { kind: 'poly', points: [[0, 0], [5, 5], [10, 0]], stroke: 'thin' },
      { kind: 'fill', points: [[0, 0], [3, 1], [3, -1]] },
      { kind: 'text', at: [100, 100], text: 'Ø8 H7 (+0.015 / 0) <M3 & more> ±0.1 −0.2', size: 2.5, anchor: 'middle' },
      { kind: 'text', at: [20, 50], text: '72.5', size: 2.5, turn: 90 },
    ],
  };

  it('writes SVG in millimetres, y turned over, the text escaped', () => {
    const svg = sheetSvg(sheet);
    expect(svg).toContain('viewBox="0 0 420 297"');
    expect(svg).toContain('<path d="M10 287L50 287"/>');
    expect(svg).toContain('<circle cx="30" cy="267" r="5"/>');
    // A quarter arc from 0° to 90°, counter-clockwise on the sheet.
    expect(svg).toContain('<path d="M38 267A8 8 0 0 0 30 259"/>');
    expect(svg).toContain('&lt;M3 &amp; more&gt;');
    expect(svg).toContain('transform="rotate(-90 20 247)"');
    expect(svg).toContain('stroke-dasharray="3 1.5"');
  });

  it('writes a PDF whose cross-reference table points at its objects', () => {
    const pdf = Buffer.from(sheetPdf(sheet, 'Test (part)')).toString('latin1');
    expect(pdf.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...pdf.slice(xref).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(7);
    for (const [i, at] of offsets.entries()) expect(pdf.slice(at, at + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    const stream = /<< \/Length (\d+) >>\nstream\n([\s\S]*)\nendstream/.exec(pdf)!;
    expect(stream[2]).toHaveLength(Number(stream[1]));
    // The signs beyond ASCII go in as octal codes of the WinAnsi encoding: Ø is 330, ± 261, the minus an en dash (226).
    expect(stream[2]).toContain('(\\3308 H7 \\(+0.015 / 0\\) <M3 & more> \\2610.1 \\2260.2) Tj');
    expect(pdf).toContain('/Title (Test \\(part\\))');
    expect(pdf).toContain('/MediaBox [0 0 1190.551 841.89]');
  });

  it('writes a DXF with a layer for each kind of line, circles as circles', () => {
    const dxf = marksDxf(sheet.marks);
    const pairs = dxf.trimEnd().split('\n');
    expect(pairs.slice(0, 4)).toEqual(['0', 'SECTION', '2', 'HEADER']);
    expect(pairs.slice(-2)).toEqual(['0', 'EOF']);
    expect(pairs.length % 2).toBe(0);
    expect(dxf).toContain('CIRCLE\n8\nVISIBLE\n10\n30\n20\n30\n40\n5');
    expect(dxf).toContain('ARC\n8\nHIDDEN\n10\n30\n20\n30\n40\n8\n50\n0\n51\n90');
    expect(dxf).toContain('%%c8 H7 (+0.015 / 0) <M3 & more> %%p0.1 -0.2');
    expect(outlineDxf([[{ kind: 'line', a: [0, 0], b: [10, 0] }]])).toContain('LINE\n8\nCUT\n');
  });
});

describe('drawing: what a part is cut from a sheet by', () => {
  const plane = (axis: [number, number, number], center: [number, number, number]) => ({ kind: 'plane' as const, axis, center, area_mm2: 100 });
  const sides = [plane([0, 0, 1], [0, 0, 4]), plane([0, 0, -1], [0, 0, 0]), plane([1, 0, 0], [20, 0, 2]), { kind: 'cylinder' as const, axis: [0, 0, 1] as [number, number, number], center: [5, 5, 2] as [number, number, number], area_mm2: 40, radius: 2, hole: true }];
  const topology = (faces: Topology['faces']): Topology => ({ faces, edges: [], faceRanges: [], edgeRanges: [], indices: 0 });

  it('is its outline when every face is a side of the sheet or a wall square to it', () => {
    expect(notFlat(topology(sides), [0, 0, 1], [0, 4])).toBeNull();
    expect(notFlat(topology([...sides, plane([0, 0, 1], [8, 0, 2])]), [0, 0, 1], [0, 4])).toMatch(/1 face lies between its two sides/);
    expect(notFlat(topology([...sides, plane([0.707, 0, 0.707], [19, 0, 3])]), [0, 0, 1], [0, 4])).toMatch(/neither flat nor square/);
  });
});

describe('drawing: tolerances on a made part of a project', () => {
  const plate = buildTemplateModule({ template: 'plate', material: 'aluminium', name: 'Base plate' });
  const none = () => undefined;
  const run = (project: Project, ...cmds: Command[]): Project => cmds.reduce((p, cmd) => applyCommand(p, cmd, none).project, project);
  const made = (project: Project) => project.customModules[0].manufacturing!;

  it('reports a made part that is used and has no general tolerance, until it is given one', () => {
    const defined = run(createProject('t'), { type: 'module.define', module: plate });
    expect(drawingIssues(defined, makeLookup(defined, none))).toEqual([]);
    const used = run(defined, { type: 'part.add', moduleId: plate.id });
    expect(drawingIssues(used, makeLookup(used, none))).toMatchObject([{ severity: 'warning', code: 'drawing.no_tolerance', parts: [used.parts[0].id] }]);
    const set = run(used, { type: 'module.tolerances', id: plate.id, tolerance: 'm' });
    expect(drawingIssues(set, makeLookup(set, none))).toEqual([]);
  });

  it('sets, keeps and clears tolerance data through one command', () => {
    let p = run(createProject('t'), { type: 'module.define', module: plate }, { type: 'module.tolerances', id: plate.id, tolerance: 'f', ra_um: 3.2, revision: 'B', tolerances: [{ feature: 'hole', diameter: 5, fit: 'H7' }] });
    expect(made(p)).toMatchObject({ process: 'cnc', material: 'Aluminium 6061', tolerance: 'f', ra_um: 3.2, revision: 'B', tolerances: [{ feature: 'hole', diameter: 5, fit: 'H7' }] });
    // A field left out stays; null clears it.
    p = run(p, { type: 'module.tolerances', id: plate.id, finish: 'anodised', ra_um: null });
    expect(made(p)).toMatchObject({ tolerance: 'f', finish: 'anodised', revision: 'B' });
    expect(made(p).ra_um).toBeUndefined();
    expect(() => run(p, { type: 'module.tolerances', id: plate.id, tolerances: [{ feature: 'hole', diameter: 5, fit: 'h7' }] })).toThrow(/shaft class/);
    expect(() => run(p, { type: 'module.tolerances', id: 'bearing.ball.608zz', tolerance: 'm' })).toThrow(/not a custom module/);
    // Defining the part again — an edit of its shape — keeps what it was told about its tolerances.
    p = run(p, { type: 'module.define', module: buildTemplateModule({ template: 'plate', material: 'aluminium', name: 'Base plate', params: { thickness: 8 } }) });
    expect(made(p)).toMatchObject({ tolerance: 'f', finish: 'anodised', tolerances: [{ feature: 'hole', diameter: 5, fit: 'H7' }] });
    // And it all survives being saved and opened.
    expect(made(normalizeProject(JSON.parse(JSON.stringify(p))))).toEqual(made(p));
  });

  it('keeps the projection method with the project', () => {
    const p = run(createProject('t'), { type: 'project.meta', projection: 'third' });
    expect(normalizeProject(JSON.parse(JSON.stringify(p))).projection).toBe('third');
    expect(normalizeProject({ format: 'robot-studio/1', name: 'old' }).projection).toBeUndefined();
  });
});
