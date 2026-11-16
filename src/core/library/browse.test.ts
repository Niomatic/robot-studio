import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '../catalog';
import { normalizeModule } from '../project';
import { assemblePackage } from './assemble';
import { bearingParts } from './bearings';
import { libraryOfPart, libraryOutline, libraryOutlines, libraryParts } from './browse';
import { fastenerParts } from './fasteners';
import { libraryModule } from './index';
import { packageManifest, setAddedLibraries } from './packages';
import { partDrawing, partDrawingSvg } from './partDrawing';

afterEach(() => setAddedLibraries([]));

describe('a library looked into (brief 149)', () => {
  it('opens every library in effect as its groups, each with what it is and how many parts it makes', () => {
    const outlines = libraryOutlines();
    expect(outlines.map((item) => [item.id, item.builtin])).toEqual([['robotstudio.passives', true], ['robotstudio.bearings', true], ['robotstudio.fasteners', true]]);
    const fasteners = libraryOutline('robotstudio.fasteners')!;
    expect(fasteners.parts).toBe(fastenerParts().length);
    expect(fasteners.groups.map((group) => group.id)).toEqual(['iso4762', 'iso7380-1', 'iso10642', 'iso4017', 'iso4026', 'iso4027', 'iso4029', 'iso4032', 'iso4035', 'iso7040', 'iso10511', 'iso7089', 'iso7093-1', 'iso7092', 'din471', 'din472', 'iso8734', 'iso2338']);
    expect(fasteners.groups[0]).toMatchObject({ name: 'Socket head cap screw', standard: 'ISO 4762 · DIN 912', parts: 188, sizes: 'M1.6 … M24' });
    expect(fasteners.groups.find((group) => group.id === 'din471')).toMatchObject({ name: 'Retaining ring for shafts', sizes: 'Ø3 … 300 mm' });
    const bearings = libraryOutline('robotstudio.bearings')!;
    expect(bearings.parts).toBe(bearingParts().length);
    expect(bearings.groups.map((group) => group.name)).toEqual(expect.arrayContaining(['Deep-groove ball bearings', 'Tapered roller bearings', 'Linear ball bearings', 'Rod end bearings']));
    expect(bearings.groups[0]).toMatchObject({ id: 'deep-groove-ball', standard: 'ISO 15' });
    expect(bearings.groups[0].note).toContain('Series 60, 62, 63');
    expect(bearings.groups[0].readFrom).toContain('NSK');
    // Every part is in exactly one group of its library.
    for (const outline of outlines) expect(outline.groups.reduce((sum, group) => sum + group.parts, 0)).toBe(outline.parts);
    expect(libraryOutline('nothing.there')).toBeUndefined();
  });

  it('lists a board component once for each package, as a part of a typical value that can be made', () => {
    const passives = libraryOutline('robotstudio.passives')!;
    expect(passives.parts).toBe(61);
    const chips = passives.groups.find((group) => group.id === 'resistor.chip')!;
    expect(chips).toMatchObject({ sizes: '0402 … 2512' });
    expect(chips.note).toContain('typical value');
    const { parts } = libraryParts('robotstudio.passives', { group: 'resistor.chip' })!;
    expect(parts).toHaveLength(chips.parts);
    for (const def of parts) expect(normalizeModule(JSON.parse(JSON.stringify(def)), 'builtin').id).toMatch(/^std\.r\./);
    // A value in the middle of the range, which a reader knows.
    expect(parts.find((def) => def.id.startsWith('std.r.0603.'))!.id).toBe('std.r.0603.1k.1pct');
    // A component of any other value is still of its kind.
    expect(libraryOfPart('std.r.0603.4k7.1pct')).toMatchObject({ library: { id: 'robotstudio.passives' }, group: { id: 'resistor.chip' } });
  });

  it('lists the parts of a library page by page, by group, and by what a search finds — the named part first', () => {
    const all = libraryParts('robotstudio.fasteners')!;
    expect(all.total).toBe(fastenerParts().length);
    const page = libraryParts('robotstudio.fasteners', { offset: 100, limit: 25 })!;
    expect(page.total).toBe(all.total);
    expect(page.parts.map((def) => def.id)).toEqual(all.parts.slice(100, 125).map((def) => def.id));
    const group = libraryParts('robotstudio.fasteners', { group: 'iso4032' })!;
    expect(group.parts.map((def) => def.id).slice(0, 3)).toEqual(['fastener.nut.hex-m1.6', 'fastener.nut.hex-m2', 'fastener.nut.hex-m2.5']);
    expect(libraryParts('robotstudio.fasteners', { query: 'DIN 912 M4x16' })!.parts[0].id).toBe('fastener.screw.shcs-m4x16');
    expect(libraryParts('robotstudio.fasteners', { group: 'iso4762', query: 'm4' })!.parts.every((def) => def.id.startsWith('fastener.screw.shcs-m4x'))).toBe(true);
    // A search stays inside its library and its group.
    expect(libraryParts('robotstudio.fasteners', { query: '6204' })!.total).toBe(0);
    expect(libraryParts('robotstudio.bearings', { query: '6204-2RS' })!.parts[0].id).toBe('bearing.ball.6204-2rs');
    expect(libraryParts('robotstudio.fasteners', { group: 'iso4032', query: 'ISO 4762 M4x16' })!.total).toBe(0);
    expect(libraryParts('robotstudio.fasteners', { group: 'no-such-group' })!.total).toBe(0);
    expect(libraryParts('nothing.there')).toBeUndefined();
    expect(libraryOfPart('fastener.ring.ext-20')).toMatchObject({ library: { id: 'robotstudio.fasteners' }, group: { id: 'din471' } });
    expect(libraryOfPart('bearing.ball.6204zz')).toMatchObject({ library: { id: 'robotstudio.bearings' }, group: { id: 'deep-groove-ball' } });
    expect(libraryOfPart('motor.stepper.nema17-40')).toBeUndefined();
  });

  it('opens an added library like its own, and forgets it with it', () => {
    const manifest = packageManifest({ format: 'robot-studio-library', formatVersion: 1, id: 'test.more', name: 'More', version: '1.0.0', kind: 'mechanical', description: 'For the tests.', files: [{ path: 'p.json', holds: 'modules' }] });
    const part = { id: 'test.spacer', name: 'Spacer', category: 'structure', specs: {}, geometry: { primitives: [{ shape: { type: 'tube', outerRadius: 4, innerRadius: 2, height: 6 }, position: [0, 0, 0], color: '#888888', material: 'metal' }] } };
    setAddedLibraries([{ ...assemblePackage(manifest, () => ({ modules: [normalizeModule(part, 'library')] })), source: 'http://localhost/index.json' }]);
    expect(libraryOutline('test.more')).toMatchObject({ builtin: false, source: 'http://localhost/index.json', parts: 1, groups: [{ id: 'parts', parts: 1 }] });
    expect(libraryParts('test.more')!.parts[0].id).toBe('test.spacer');
    setAddedLibraries([]);
    expect(libraryOutline('test.more')).toBeUndefined();
  });
});

describe('the dimension drawing of a part, from its data (brief 149)', () => {
  const dims = (id: string) => Object.fromEntries(partDrawing(libraryModule(id) ?? BUILTIN_CATALOG.find((def) => def.id === id)!)!.dims.map((dim) => [dim.letter || dim.what, dim.value]));

  it('writes on a bearing and on a fastener the sizes their tables give them', () => {
    expect(dims('bearing.ball.6204zz')).toEqual({ D: 47, d: 20, B: 14 });
    expect(dims('bearing.ball.f693zz')).toEqual({ D: 8, d: 3, Df: 9.5, B: 4 });
    expect(dims('bearing.tapered.30204')).toEqual({ D: 47, d: 20, T: 15.25 });
    expect(dims('bearing.linear.lm8uu')).toEqual({ D: 15, d: 8, L: 24 });
    expect(dims('fastener.screw.shcs-m4x16')).toEqual({ dk: 7, Thread: 'M4', k: 4, L: 16 });
    expect(dims('fastener.screw.fhcs-m4x10')).toEqual({ dk: 8.96, Thread: 'M4', L: 10, k: 2.48 });
    expect(dims('fastener.screw.hex-m8x25')).toEqual({ Thread: 'M8', k: 5.3, L: 25, s: 13 });
    expect(dims('fastener.nut.hex-m5')).toEqual({ Thread: 'M5', m: 4.7, s: 8 });
    expect(dims('fastener.nut.lock-m5')).toEqual({ Thread: 'M5', h: 6.8, s: 8 });
    expect(dims('fastener.washer.m5')).toEqual({ d2: 10, d1: 5.3, h: 1 });
    expect(dims('fastener.ring.ext-20')).toEqual({ 'Ø': 24.2, d2: 19, s: 1.2 });
    expect(dims('fastener.pin.dowel-6x30')).toEqual({ d: 6, L: 30 });
    // A part no table describes says its overall sizes.
    expect(dims('fastener.standoff.m3x20')).toEqual({ 'Overall width': 6.35, 'Overall length': 20 });
  });

  it('cuts a ring along its axis and shows anything else from outside', () => {
    const drawn = (id: string) => partDrawing(libraryModule(id)!)!;
    expect([drawn('bearing.ball.6204zz').style, drawn('fastener.washer.m5').style, drawn('fastener.screw.shcs-m4x16').style, drawn('fastener.nut.hex-m5').style]).toEqual(['section', 'section', 'outside', 'outside']);
    // A section is hatched; an outside view dashes what is hidden: the socket in a head, the thread in a nut.
    const strokes = (id: string) => new Set(drawn(id).sheet.marks.flatMap((mark) => ('stroke' in mark ? [mark.stroke] : [])));
    expect(strokes('bearing.ball.6204zz').has('thin')).toBe(true);
    expect(strokes('bearing.ball.6204zz').has('hidden')).toBe(false);
    expect(strokes('fastener.screw.shcs-m4x16').has('hidden')).toBe(true);
    // Where the head goes on into itself there is no edge: the ends of the head and the tip, not a line across the head.
    const upright = drawn('fastener.screw.shcs-m4x16').sheet.marks.filter((mark) => mark.kind === 'line' && mark.stroke === 'visible' && Math.abs(mark.a[0] - mark.b[0]) < 1e-6);
    expect(upright).toHaveLength(3);
  });

  it('draws every bearing and fastener that stands along one axis, inside its sheet, and says when a part cannot be drawn', () => {
    let drawn = 0;
    for (const def of [...bearingParts().map((part) => part.def), ...fastenerParts().map((part) => part.def)]) {
      const drawing = partDrawing(def);
      // A rod end's shank stands across its eye: no profile.
      if (!drawing) {
        expect(def.id, def.id).toMatch(/^bearing\.rod-end\./);
        continue;
      }
      drawn++;
      const { width, height, marks } = drawing.sheet;
      expect(width > 20 && width < 260 && height > 15 && height < 120, `${def.id}: ${width} × ${height}`).toBe(true);
      for (const mark of marks) {
        const points = mark.kind === 'line' ? [mark.a, mark.b] : mark.kind === 'arc' ? [[mark.c[0] - mark.r, mark.c[1] - mark.r], [mark.c[0] + mark.r, mark.c[1] + mark.r]] : mark.kind === 'text' ? [mark.at] : mark.points;
        for (const [x, y] of points) expect(x >= -1e-6 && x <= width + 1e-6 && y >= -1e-6 && y <= height + 1e-6, `${def.id}: a ${mark.kind} at ${x}, ${y} on ${width} × ${height}`).toBe(true);
      }
      expect(drawing.dims.length, def.id).toBeGreaterThanOrEqual(2);
    }
    expect(drawn).toBeGreaterThan(3900);
    // A board with its headers, a motor built beside its shaft, a chip with its terminals: no drawing, and nothing pretends there is one.
    expect(partDrawing(BUILTIN_CATALOG.find((def) => def.category === 'controller')!)).toBeUndefined();
    expect(partDrawing(BUILTIN_CATALOG.find((def) => def.id === 'motor.servo.ds3218')!)).toBeUndefined();
    expect(partDrawing(libraryModule('std.r.0603.10k.1pct')!)).toBeUndefined();
    const svg = partDrawingSvg(libraryModule('bearing.ball.6204zz')!)!;
    expect(svg).toContain('<svg');
    expect(svg).toContain('D 47');
    expect(svg).toContain('6204ZZ ball bearing 20×47×14');
    // Where its name is written beside it already, the sheet leaves it off — and is that much lower.
    const bare = partDrawingSvg(libraryModule('bearing.ball.6204zz')!, { title: false })!;
    expect(bare).not.toContain('ball bearing');
    expect(partDrawing(libraryModule('bearing.ball.6204zz')!, { title: false })!.sheet.height).toBeLessThan(partDrawing(libraryModule('bearing.ball.6204zz')!)!.sheet.height);
  });
});
