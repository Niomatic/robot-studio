import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG, searchModules } from '../catalog';
import standards from '../../../scripts/library/fastener-standards.json';
import { geometryBounds } from '../geometry';
import { createProject, makeLookup, normalizeModule } from '../project';
import { assemblePackage } from './assemble';
import { checkLibrary } from './check';
import { FASTENER_TYPES, HAS_LENGTH, THREADED, type FastenerColumn } from './fastenerData';
import { fastenerByDesignation, fastenerFamilies, fastenerModule, fastenerParts, fastenersNamed, fastenersSkipped, findFasteners, popularFasteners } from './fasteners';
import { libraryModule, searchCatalog, searchLibrary } from './index';
import { libraryPackages, packageManifest, setAddedLibraries } from './packages';

/**
 * The fasteners the catalogue wrote by hand before the library (src/core/catalog/hardware.ts up
 * to 2026-11-16), as they stood there. Saved projects and the reference hexapod name them.
 */
const CAP_SCREWS: [number, number, number, number[]][] = [
  [2, 3.8, 2, [6, 10]],
  [2.5, 4.5, 2.5, [6, 10]],
  [3, 5.5, 3, [6, 8, 10, 12, 16, 20, 30]],
  [4, 7, 4, [10, 16, 20, 30]],
  [5, 8.5, 5, [12, 20, 30]],
  [6, 10, 6, [16, 30]],
];
const NUTS: [number, number, number][] = [[2, 4, 1.6], [2.5, 5, 2], [3, 5.5, 2.4], [4, 7, 3.2], [5, 8, 4.7], [6, 10, 5.2]];
const WASHERS: [number, number, number, number][] = [[3, 3.2, 7, 0.5], [4, 4.3, 9, 0.8], [5, 5.3, 10, 1]];

const family = (id: string) => fastenerFamilies().find((item) => item.id === id)!;
const cell = (id: string, key: string, column: FastenerColumn) => family(id).rows[key]?.[family(id).columns.indexOf(column)] ?? undefined;

afterEach(() => setAddedLibraries([]));

describe('the standard library of fasteners (brief 148, roadmap item 20)', () => {
  it('makes a sound module for every fastener, each under an id of its own and inside the envelope of its standard', () => {
    const parts = fastenerParts();
    expect(parts.length).toBeGreaterThan(1500);
    expect(fastenersSkipped()).toEqual([]);
    expect(new Set(parts.map((part) => part.type))).toEqual(new Set(FASTENER_TYPES));
    const ids = new Set<string>();
    for (const part of parts) {
      const { def } = part;
      expect(ids.has(def.id), def.id).toBe(false);
      ids.add(def.id);
      // It survives the gate every module from outside goes through.
      const copy = normalizeModule(JSON.parse(JSON.stringify(def)), 'builtin');
      expect(copy.specs).toEqual(def.specs);
      expect(def.category).toBe('fastener');
      expect(def.mass_g, def.id).toBeGreaterThan(0);
      expect(HAS_LENGTH.includes(part.type), def.id).toBe(part.length !== undefined);
      const bounds = geometryBounds(def.geometry), at = (column: FastenerColumn) => part.family.rows[THREADED.includes(part.type) ? `M${part.d}` : String(part.d)][part.family.columns.indexOf(column)]!;
      const close = (value: number, wanted: number) => expect(value, `${def.id}: ${value} for ${wanted}`).toBeCloseTo(wanted, 6);
      if (part.type === 'set-screw' || part.type === 'countersunk') {
        // Nothing stands out of the hole: from the surface down to its length.
        close(bounds.max[2], 0);
        close(bounds.min[2], -part.length!);
      } else if (part.length !== undefined && part.type !== 'pin') {
        // A screw: its head above the seat, as high as its standard says and no wider; its thread below, as long as it is named.
        close(bounds.max[2], at('k'));
        close(bounds.min[2], -part.length);
        expect(bounds.max[0], def.id).toBeLessThanOrEqual((part.type === 'hex-head' ? at('s') / Math.cos(Math.PI / 6) : at('dk')) / 2 + 1e-3);
      }
      const shank = def.ports!.find((port) => port.id === 'shank');
      if (part.length !== undefined && part.type !== 'pin') expect([shank?.diameter, shank?.length, shank?.axis], def.id).toEqual([part.d, part.length, [0, 0, -1]]);
      if (part.type === 'hex-nut' || part.type === 'lock-nut') expect(def.ports!.find((port) => port.id === 'bore')!.diameter, def.id).toBe(part.d);
      if (part.type === 'ring-external') expect([bounds.min[0], def.ports!.find((port) => port.id === 'bore')!.diameter], def.id).toEqual([-(at('d2') / 2 + at('b')), part.d]);
      if (part.type === 'ring-internal') expect([bounds.max[0], def.ports!.find((port) => port.id === 'outer')!.diameter], def.id).toEqual([at('d2') / 2, part.d]);
      if (part.type === 'pin') expect([bounds.max[0] * 2, bounds.max[2] - bounds.min[2]], def.id).toEqual([part.d, part.length]);
    }
    // What the catalogue shows before anything is searched are the library's own objects, not copies.
    const popular = popularFasteners();
    expect(popular.length).toBeGreaterThan(60);
    for (const def of popular) expect(BUILTIN_CATALOG.find((item) => item.id === def.id), def.id).toBe(def);
  });

  it('keeps every fastener the catalogue wrote by hand before: its id, its envelope, its ports and its mass', () => {
    const before: string[] = [];
    for (const [d, dk, k, lengths] of CAP_SCREWS) for (const L of lengths) {
      const id = `fastener.screw.shcs-m${d}x${L}`, def = libraryModule(id)!;
      before.push(id);
      expect(def, id).toBeDefined();
      expect(def.name).toBe(`M${d}×${L} socket head cap screw`);
      expect(def.specs).toMatchObject({ thread: `M${d}`, length_mm: L, head_diameter_mm: dk, head_height_mm: k });
      // The cylinder dk × k on the seat, the thread d × L below it: what the hand-written screw was.
      const bounds = geometryBounds(def.geometry);
      expect(bounds.min.map((n) => Math.round(n * 1e6) / 1e6)).toEqual([-dk / 2, -dk / 2, -L]);
      expect(bounds.max.map((n) => Math.round(n * 1e6) / 1e6)).toEqual([dk / 2, dk / 2, k]);
      expect(def.ports).toEqual([{ id: 'shank', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, -1], diameter: d, length: L, note: 'Under-head seat, pointing to the tip' }]);
      expect(def.mass_g).toBe(Math.round((Math.PI / 4) * (d * d * L + dk * dk * k) * 7.85e-3 * 10) / 10);
      expect(def.standard).toBe('ISO 4762');
    }
    for (const [d, af, h] of NUTS) {
      const id = `fastener.nut.hex-m${d}`, def = libraryModule(id)!;
      before.push(id);
      expect(def, id).toBeDefined();
      expect(def.name).toBe(`M${d} hex nut`);
      expect(def.specs).toMatchObject({ thread: `M${d}`, across_flats_mm: af, height_mm: h });
      // The very primitive it was: a captive nut still fits the pocket that was cut for it.
      expect(def.geometry.primitives).toEqual([{ shape: { type: 'extrude', points: expect.any(Array), height: h, circles: [[0, 0, d / 2]] }, position: [0, 0, 0], color: '#c2c6cc', material: 'metal' }]);
      expect(geometryBounds(def.geometry).max[2]).toBe(h / 2);
      expect(def.ports).toEqual([
        { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: h },
        { id: 'face', kind: 'face', position: [0, 0, h / 2], axis: [0, 0, 1] },
      ]);
      expect(def.mass_g).toBe(Math.round(0.866 * af * af * h * 7.85e-3 * 0.75 * 10) / 10);
    }
    for (const [d, di, da, t] of WASHERS) {
      const id = `fastener.washer.m${d}`, def = libraryModule(id)!;
      before.push(id);
      expect(def, id).toBeDefined();
      expect(def.name).toBe(`M${d} flat washer`);
      expect(def.specs).toMatchObject({ thread: `M${d}`, inner_diameter_mm: di, outer_diameter_mm: da, thickness_mm: t });
      expect(def.geometry.primitives).toEqual([{ shape: { type: 'tube', outerRadius: da / 2, innerRadius: di / 2, height: t }, position: [0, 0, 0], color: '#c2c6cc', material: 'metal' }]);
      expect(def.ports).toEqual([{ id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: di, length: t }]);
      expect(def.mass_g).toBe(Math.round((Math.PI / 4) * (da * da - di * di) * t * 7.85e-3 * 100) / 100);
    }
    expect(before).toHaveLength(29);
    // They are all among what the catalogue shows before anything is searched.
    for (const id of before) expect(BUILTIN_CATALOG.find((item) => item.id === id), id).toEqual(libraryModule(id));
    // The standoffs are no standard's: they stay as they were written.
    expect(BUILTIN_CATALOG.find((item) => item.id === 'fastener.standoff.m3x35-mf')?.specs).toMatchObject({ thread: 'M3', length_mm: 35, stud_length_mm: 6 });
    expect(makeLookup(createProject(), () => undefined)('fastener.screw.shcs-m4x25')?.name).toBe('M4×25 socket head cap screw');
  });

  it('holds its tables to what they have to agree on among themselves', () => {
    for (const key of Object.keys(family('iso4762').rows)) {
      const d = Number(key.slice(1));
      // A cap screw's head is as high as its thread is thick; knurled, it may be a little wider than plain.
      expect([key, cell('iso4762', key, 'k')]).toEqual([key, d]);
      expect(cell('iso4762', key, 'dkk')!, key).toBeGreaterThan(cell('iso4762', key, 'dk')!);
      expect(cell('iso4762', key, 'dkk')!, key).toBeLessThan(cell('iso4762', key, 'dk')! * 1.06);
    }
    // A countersunk head is a 90° cone: as high as it is wider than its thread, on each side.
    for (const key of Object.keys(family('iso10642').rows)) expect((cell('iso10642', key, 'dk')! - Number(key.slice(1))) / 2, key).toBeCloseTo(cell('iso10642', key, 'k')!, 2);
    // One spanner for a thread: the hexagon of the screw, of the nut, of the thin nut and of both lock nuts — tables of two sources.
    for (const key of Object.keys(family('iso4032').rows)) {
      const s = cell('iso4032', key, 's');
      for (const other of ['iso4017', 'iso4035', 'iso7040', 'iso10511']) if (cell(other, key, 's') !== undefined) expect([other, key, cell(other, key, 's')]).toEqual([other, key, s]);
      expect(cell('iso4035', key, 'm')!, key).toBeLessThan(cell('iso4032', key, 'm')!);
    }
    for (const key of Object.keys(family('iso7040').rows)) expect(cell('iso10511', key, 'h')!, key).toBeLessThan(cell('iso7040', key, 'h')!);
    // A normal or a small washer has the fine clearance hole of ISO 273 — the washer table against the hole table.
    const fine = (key: string) => libraryPackages().find((pkg) => pkg.id === 'robotstudio.fasteners')!.fasteners!.threads[key].fine;
    for (const id of ['iso7089', 'iso7092']) for (const key of Object.keys(family(id).rows)) expect([id, key, cell(id, key, 'd1')]).toEqual([id, key, fine(key)]);
    for (const key of Object.keys(family('iso7093-1').rows)) {
      if (cell('iso7089', key, 'd2')) expect(cell('iso7093-1', key, 'd2')!, key).toBeGreaterThan(cell('iso7089', key, 'd2')!);
      if (cell('iso7092', key, 'd2') && cell('iso7089', key, 'd2')) expect(cell('iso7092', key, 'd2')!, key).toBeLessThan(cell('iso7089', key, 'd2')!);
    }
    for (const id of ['iso7089', 'iso7092', 'iso7093-1']) for (const key of Object.keys(family(id).rows)) if (cell(id, key, 'hmax')) expect(cell(id, key, 'hmax')!, `${id} ${key}`).toBeGreaterThan(cell(id, key, 'h')!);
    // A ring is thinner than its groove is wide, and smaller than its seat before it is sprung on (larger, for a bore).
    for (const [id, sign] of [['din471', -1], ['din472', 1]] as const) {
      for (const key of Object.keys(family(id).rows)) {
        const d = Number(key), where = `${id} ${key}`;
        expect(cell(id, key, 's')!, where).toBeLessThan(cell(id, key, 'm')!);
        expect(Math.sign(cell(id, key, 'd2')! - d), where).toBe(sign);
        expect(Math.sign(cell(id, key, 'd3')! - cell(id, key, 'd2')!), where).toBe(sign);
        // The groove is as deep as the table says: half of what its diameter differs from the seat.
        expect(Math.abs(cell(id, key, 'd2')! - d) / 2, where).toBeCloseTo(cell(id, key, 't')!, 1);
      }
    }
    // A hardened pin and a plain one of a diameter have the same chamfer.
    for (const key of Object.keys(family('iso8734').rows)) expect([key, cell('iso8734', key, 'c')]).toEqual([key, cell('iso2338', key, 'c')]);
  });

  it('has every cell the standards themselves were read for: the third reading beside the two transcriptions it is converted from', () => {
    let cells = 0, lists = 0;
    for (const [id, read] of Object.entries(standards.families as Record<string, { columns: string[]; rows: Record<string, (number | null)[]>; lengths?: number[] }>)) {
      const own = family(id);
      expect(own, id).toBeDefined();
      for (const [key, row] of Object.entries(read.rows)) {
        // A size beyond the library's range (M30, a ring over 300 mm) is not held; one it has is held to every cell that was read.
        if (!own.rows[key]) continue;
        read.columns.forEach((column, i) => {
          if (row[i] === null) return;
          expect([id, key, column, cell(id, key, column as FastenerColumn)]).toEqual([id, key, column, row[i]]);
          cells++;
        });
      }
      if (read.lengths) {
        // The nominal lengths are the standard's own, as far as the family's sizes reach.
        const longest = Math.max(...own.lengths!);
        expect([id, own.lengths]).toEqual([id, read.lengths.filter((length) => length >= Math.min(...own.lengths!) && length <= longest)]);
        lists++;
      }
    }
    expect(cells).toBeGreaterThan(2000);
    expect(lists).toBe(8);
    // What two open transcriptions had wrong, and the standards have right: the lengths a size is made in.
    expect(fastenersNamed('ISO 4762 M20').map((part) => part.length)).toEqual([30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200]);
    expect(fastenersNamed('ISO 4026 M3').map((part) => part.length)).toEqual([3, 4, 5, 6, 8, 10, 12, 16]);
    expect(fastenersNamed('ISO 10642 M5').map((part) => part.length)).toEqual([8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50]);
    expect(fastenerByDesignation('ISO 7093 M20')!.def.specs).toMatchObject({ inner_diameter_mm: 21, outer_diameter_mm: 60, thickness_mm: 4 });
    expect(fastenerByDesignation('ISO 7089 M14')!.def.specs).toMatchObject({ inner_diameter_mm: 15, outer_diameter_mm: 28, thickness_mm: 2.5 });
  });

  it('finds a fastener by its standard and size, as people and catalogues write it', () => {
    const id = (text: string) => fastenerByDesignation(text)?.def.id;
    expect(['M3x10 SHCS', 'ISO 4762 M4x16', 'iso4762 m4×16', 'DIN 912 M4x16', 'din912 M2.5 x 6', 'M5X20 socket head cap screw', 'allen screw m6x30'].map(id)).toEqual(['fastener.screw.shcs-m3x10', 'fastener.screw.shcs-m4x16', 'fastener.screw.shcs-m4x16', 'fastener.screw.shcs-m4x16', 'fastener.screw.shcs-m2.5x6', 'fastener.screw.shcs-m5x20', 'fastener.screw.shcs-m6x30']);
    expect(['ISO 7380 M4x8', 'ISO 7380-1 M4x8', 'button head M3x6', 'ISO 10642 M5x12', 'DIN 7991 M5x12', 'countersunk m3x8', 'ISO 4017 M8x25', 'DIN 933 M8x25', 'hex bolt M6x20'].map(id)).toEqual(['fastener.screw.bhcs-m4x8', 'fastener.screw.bhcs-m4x8', 'fastener.screw.bhcs-m3x6', 'fastener.screw.fhcs-m5x12', 'fastener.screw.fhcs-m5x12', 'fastener.screw.fhcs-m3x8', 'fastener.screw.hex-m8x25', 'fastener.screw.hex-m8x25', 'fastener.screw.hex-m6x20']);
    expect(['ISO 4029 M4x6', 'DIN 916 M4x6', 'set screw M3x4', 'cone point set screw M5x8', 'ISO 4027 M5x8', 'grub screw m4x6'].map(id)).toEqual(['fastener.setscrew.cup-m4x6', 'fastener.setscrew.cup-m4x6', 'fastener.setscrew.flat-m3x4', 'fastener.setscrew.cone-m5x8', 'fastener.setscrew.cone-m5x8', 'fastener.setscrew.flat-m4x6']);
    expect(['M3 nut', 'ISO 4032 M5', 'DIN 934 M5', 'M4 thin nut', 'ISO 4035 M4', 'M5 nyloc', 'm6 lock nut', 'ISO 7040 M6', 'ISO 10511 M4', 'DIN 985 M4'].map(id)).toEqual(['fastener.nut.hex-m3', 'fastener.nut.hex-m5', 'fastener.nut.hex-m5', 'fastener.nut.thin-m4', 'fastener.nut.thin-m4', 'fastener.nut.lock-m5', 'fastener.nut.lock-m6', 'fastener.nut.lock-m6', 'fastener.nut.lock-thin-m4', 'fastener.nut.lock-thin-m4']);
    expect(['M4 washer', 'ISO 7089 M4', 'DIN 125 M4', 'ISO 7092 M4', 'M5 large washer', 'DIN 9021 M5', 'fender washer m6'].map(id)).toEqual(['fastener.washer.m4', 'fastener.washer.m4', 'fastener.washer.m4', 'fastener.washer.small-m4', 'fastener.washer.large-m5', 'fastener.washer.large-m5', 'fastener.washer.large-m6']);
    expect(['DIN 471 20', 'din471 20x1.2', 'circlip 20', 'DIN 472 47', 'internal circlip 47 mm', 'ISO 8734 6x30', 'ISO 8734 6 m6 x 30', 'DIN 6325 6x30', 'dowel pin 3x10', 'ISO 2338 4x16', 'parallel pin 4 h8 x 16'].map(id)).toEqual(['fastener.ring.ext-20', 'fastener.ring.ext-20', 'fastener.ring.ext-20', 'fastener.ring.int-47', 'fastener.ring.int-47', 'fastener.pin.dowel-6x30', 'fastener.pin.dowel-6x30', 'fastener.pin.dowel-6x30', 'fastener.pin.dowel-3x10', 'fastener.pin.parallel-4x16', 'fastener.pin.parallel-4x16']);
    // A screw named without its length is every standard length of that size; a size with a length and no kind is that screw of every kind.
    expect(fastenersNamed('ISO 4762 M3').map((part) => part.length)).toEqual([5, 6, 8, 10, 12, 16, 20, 25, 30]);
    expect(fastenersNamed('M3x10').map((part) => part.def.id)).toEqual(['fastener.screw.shcs-m3x10', 'fastener.screw.bhcs-m3x10', 'fastener.screw.fhcs-m3x10', 'fastener.screw.hex-m3x10', 'fastener.setscrew.flat-m3x10', 'fastener.setscrew.cone-m3x10', 'fastener.setscrew.cup-m3x10']);
    // What names no fastener is not taken for one: a thread alone, a bearing, a motor, a length the standard does not have.
    expect(['M3', '6204', '608zz', 'nema17', 'MR105', '20x47x14', 'ISO 4762 M3x11', 'ISO 4762 M3x100', 'lead screw nut', 'ISO 9999 M3x10', ''].map(id)).toEqual(Array(11).fill(undefined));
    expect(fastenerModule('fastener.screw.shcs-m3x10')).toBe(fastenerModule('fastener.screw.shcs-m3x10'));
    expect(fastenerModule('fastener.screw.shcs-m3x11')).toBeUndefined();
    expect(fastenerModule('fastener.standoff.m3x10')).toBeUndefined();
  });

  it('says of a part what a designer needs: the hole it goes through, the key that turns it, the groove it sits in', () => {
    expect(fastenerByDesignation('ISO 4762 M3x10')!.def.specs).toEqual({ thread: 'M3', pitch_mm: 0.5, length_mm: 10, head_diameter_mm: 5.5, head_diameter_knurled_mm: 5.68, head_height_mm: 3, socket_mm: 2.5, thread_length_mm: 10, clearance_hole_mm: 3.4, tap_drill_mm: 2.5 });
    // Longer than its thread length, a screw has a plain shank under its head.
    expect(fastenerByDesignation('ISO 4762 M3x30')!.def.specs.thread_length_mm).toBe(18);
    expect(fastenerByDesignation('ISO 7380 M4x8')!.def.specs).toMatchObject({ head_diameter_mm: 7.6, head_height_mm: 2.2, socket_mm: 2.5 });
    expect(fastenerByDesignation('ISO 10642 M4x10')!.def.specs).toMatchObject({ head_diameter_mm: 8.96, head_height_mm: 2.48, socket_mm: 2.5 });
    expect(fastenerByDesignation('ISO 4017 M8x25')!.def.specs).toMatchObject({ across_flats_mm: 13, head_height_mm: 5.3, clearance_hole_mm: 9 });
    expect(fastenerByDesignation('ISO 4029 M4x6')!.def.specs).toMatchObject({ thread: 'M4', length_mm: 6, socket_mm: 2 });
    expect(fastenerByDesignation('ISO 7040 M5')!.def.specs).toMatchObject({ across_flats_mm: 8, height_mm: 6.8 });
    expect(fastenerByDesignation('ISO 7093 M5')!.def.specs).toMatchObject({ inner_diameter_mm: 5.3, outer_diameter_mm: 15 });
    const ring = fastenerByDesignation('DIN 471 20')!.def;
    expect(ring.name).toBe('Retaining ring for a Ø20 shaft (20×1.2)');
    expect(ring.specs).toMatchObject({ shaft_diameter_mm: 20, thickness_mm: 1.2, groove_diameter_mm: 19, groove_width_mm: 1.3, groove_depth_mm: 0.5 });
    expect(ring.description).toContain('groove Ø19 × 1.3 wide');
    expect(ring.mass_g).toBe(1.3);
    expect(fastenerByDesignation('DIN 472 47')!.def.specs).toMatchObject({ bore_diameter_mm: 47, thickness_mm: 1.75, groove_diameter_mm: 49.5 });
    expect(fastenerByDesignation('ISO 8734 6x30')!.def).toMatchObject({ name: 'Ø6×30 dowel pin, hardened', specs: { diameter_mm: 6, length_mm: 30, tolerance: 'm6', hardened: 'yes' } });
    // A lock nut's seat is its hexagon; the insert is behind it, toward the end of the screw.
    const lock = fastenerByDesignation('ISO 7040 M5')!.def;
    expect(lock.ports!.map((port) => port.id)).toEqual(['bore', 'face']);
    expect(geometryBounds(lock.geometry)).toMatchObject({ min: [expect.any(Number), expect.any(Number), -3.4], max: [expect.any(Number), expect.any(Number), 3.4] });
  });

  it('finds the fasteners that fit a need', () => {
    const screws = findFasteners({ kind: 'ISO 4762', thread: 'M4', min_length_mm: 10, max_length_mm: 20 });
    expect(screws.map((part) => part.size)).toEqual(['M4x10', 'M4x12', 'M4x16', 'M4x20']);
    expect(findFasteners({ kind: 'socket-cap', thread: 'm4', length_mm: 16 }).map((part) => part.def.id)).toEqual(['fastener.screw.shcs-m4x16']);
    expect(findFasteners({ kind: 'nut', thread: 'M6' }).map((part) => part.def.id)).toEqual(['fastener.nut.hex-m6', 'fastener.nut.thin-m6', 'fastener.nut.lock-m6', 'fastener.nut.lock-thin-m6']);
    expect(findFasteners({ kind: 'washer', thread: 'M3' }).map((part) => part.def.id)).toEqual(['fastener.washer.m3', 'fastener.washer.large-m3', 'fastener.washer.small-m3']);
    expect(findFasteners({ kind: 'DIN 471', diameter_mm: 25 }).map((part) => part.def.id)).toEqual(['fastener.ring.ext-25']);
    expect(findFasteners({ kind: 'pin', diameter_mm: 5, length_mm: 20 }).map((part) => part.def.id)).toEqual(['fastener.pin.dowel-5x20', 'fastener.pin.parallel-5x20']);
    expect(findFasteners({ kind: 'nothing there is' })).toEqual([]);
  });

  it('is searched like the catalogue, with the fastener a query names first', () => {
    const ids = (query: string) => searchLibrary({ query }).map((def) => def.id);
    expect(ids('M3x10 SHCS')[0]).toBe('fastener.screw.shcs-m3x10');
    expect(ids('ISO 4762 M4x16')[0]).toBe('fastener.screw.shcs-m4x16');
    expect(ids('DIN 471 20')[0]).toBe('fastener.ring.ext-20');
    expect(ids('m5 nyloc')[0]).toBe('fastener.nut.lock-m5');
    // Every word, the way the catalogue is searched: by tag, by standard, by a spec.
    expect(ids('countersunk m4').every((id) => id.startsWith('fastener.screw.fhcs-m4x'))).toBe(true);
    expect(ids('across_flats_mm 13')).toEqual(expect.arrayContaining(['fastener.nut.hex-m8', 'fastener.screw.hex-m8x25']));
    expect(ids('پیچ m3x8')).toContain('fastener.screw.shcs-m3x8');
    // A bearing is still found as before, and a category keeps the other library out.
    expect(ids('6204 2rs')[0]).toBe('bearing.ball.6204-2rs');
    expect(searchLibrary({ query: 'M3x10', category: 'bearing' })).toEqual([]);
    expect(searchLibrary({ query: '6204', category: 'fastener' })).toEqual([]);
    expect(searchLibrary({ category: 'fastener' }).length).toBe(fastenerParts().length);
    // Through the catalogue: the named one first, then what is listed, then the rest of the library.
    const found = searchCatalog(BUILTIN_CATALOG, { query: 'ISO 4762 M3x25' }).map((def) => def.id);
    expect(found[0]).toBe('fastener.screw.shcs-m3x25');
    expect(searchModules(BUILTIN_CATALOG, { query: 'm3 nut' }).map((def) => def.id)).toContain('fastener.nut.hex-m3');
  });

  it('makes the fasteners of an added package like its own, and refuses a table that cannot be', () => {
    const manifest = packageManifest({ format: 'robot-studio-library', formatVersion: 1, id: 'test.more', name: 'More', version: '1.0.0', kind: 'mechanical', description: 'For the tests.', files: [{ path: 'f.json', holds: 'fasteners' }] });
    const nut = { id: 'test-square', type: 'hex-nut', kind: 'nut', code: 'test', noun: 'test nut', subcategory: 'Test nut', standard: 'DIN 9999', summary: 'A nut for the tests.', source: { title: 'the tests' }, columns: ['m', 's'], rows: { M3: [2, 5.5], M7: [5, 11] } };
    const make = (families: unknown[], threads?: unknown) => assemblePackage(manifest, () => ({ families, ...(threads ? { threads } : {}) }));
    const count = fastenerParts().length;
    const pkg = make([nut], { M7: [1, 7.4, 7.6, 8] });
    setAddedLibraries([pkg]);
    expect(fastenerParts().length).toBe(count + 2);
    expect(checkLibrary(pkg)).toMatchObject({ bearings: 0, fasteners: 2, packages: 0 });
    // The app's own library says what M3 is; the package what M7 is.
    expect(libraryModule('fastener.nut.test-m3')).toMatchObject({ name: 'M3 test nut', source: 'library', standard: 'DIN 9999', specs: { pitch_mm: 0.5 } });
    expect(libraryModule('fastener.nut.test-m7')!.specs.pitch_mm).toBe(1);
    expect(fastenerByDesignation('DIN 9999 M7')?.def.id).toBe('fastener.nut.test-m7');
    setAddedLibraries([]);
    expect(fastenerParts().length).toBe(count);
    expect(libraryModule('fastener.nut.test-m3')).toBeUndefined();

    expect(() => make([{ ...nut, type: 'rivet' }])).toThrow('type "rivet" is not known');
    expect(() => make([{ ...nut, columns: ['m'], rows: { M3: [2] } }])).toThrow('s is missing');
    expect(() => make([{ ...nut, rows: { M3: [2, 2.5] } }])).toThrow('the hexagon has to be wider than the thread');
    expect(() => make([{ ...nut, rows: { '3': [2, 5.5] } }])).toThrow('a thread size is written "M3"');
    expect(() => make([{ ...nut, source: {} }])).toThrow('source.title');
    expect(() => make([{ ...nut, type: 'socket-cap', columns: ['dk', 'k', 's', 'lmin', 'lmax'], rows: { M3: [5.5, 3, 2.5, 5, 30] } }])).toThrow('lengths lists the nominal lengths');
    expect(() => make([nut], { M7: [5] })).toThrow('Thread "M7"');
    // Every fastener in it is already there: the app's own come first.
    const same = make([{ ...nut, id: 'iso4032' }]);
    setAddedLibraries([same]);
    expect(libraryModule('fastener.nut.hex-m3')!.source).toBe('builtin');
    expect(() => checkLibrary(same)).toThrow('every fastener in it is already in the libraries');
  });
});
