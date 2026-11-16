import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG, searchModules } from '../catalog';
import { createProject, makeLookup, normalizeModule } from '../project';
import iso15 from './iso15.fixture.json';
import { bearingByDesignation, bearingModule, bearingParts, bearingsSkipped, bearingsStarting, designationKey, findBearings, popularBearings } from './bearings';
import { fastenerParts } from './fasteners';
import { libraryModule, searchLibrary } from './index';

/** The bearings the catalogue listed by hand before the library (brief 148): id → bore × outside × width. Saved projects name them. */
const BEFORE: Record<string, [number, number, number]> = {
  'bearing.ball.mr105zz': [5, 10, 4], 'bearing.ball.623zz': [3, 10, 4], 'bearing.ball.624zz': [4, 13, 5], 'bearing.ball.625zz': [5, 16, 5], 'bearing.ball.626zz': [6, 19, 6], 'bearing.ball.688zz': [8, 16, 5],
  'bearing.ball.608zz': [8, 22, 7], 'bearing.ball.6000zz': [10, 26, 8], 'bearing.ball.6001zz': [12, 28, 8], 'bearing.ball.6002zz': [15, 32, 9], 'bearing.ball.6200zz': [10, 30, 9], 'bearing.ball.6201zz': [12, 32, 10],
  'bearing.ball.6202zz': [15, 35, 11], 'bearing.ball.6204zz': [20, 47, 14], 'bearing.ball.6205zz': [25, 52, 15], 'bearing.ball.6804zz': [20, 32, 7],
  'bearing.ball.f693zz': [3, 8, 4], 'bearing.ball.f623zz': [3, 10, 4], 'bearing.ball.f625zz': [5, 16, 5], 'bearing.ball.f608zz': [8, 22, 7], 'bearing.ball.f688zz': [8, 16, 5],
  'bearing.needle.hk0608': [6, 10, 8], 'bearing.needle.hk0810': [8, 12, 10], 'bearing.needle.hk1010': [10, 14, 10], 'bearing.needle.hk1212': [12, 18, 12],
  'bearing.needle.na4900': [10, 22, 13], 'bearing.needle.na4901': [12, 24, 13], 'bearing.needle.na4902': [15, 28, 13],
  'bearing.cylindrical.nu202': [15, 35, 11], 'bearing.cylindrical.nu204': [20, 47, 14], 'bearing.cylindrical.nu205': [25, 52, 15],
  'bearing.tapered.30202': [15, 35, 11.75], 'bearing.tapered.30203': [17, 40, 13.25], 'bearing.tapered.30204': [20, 47, 15.25], 'bearing.tapered.30205': [25, 52, 16.25],
  'bearing.thrust.51100': [10, 24, 9], 'bearing.thrust.51101': [12, 26, 9], 'bearing.thrust.51102': [15, 28, 9], 'bearing.thrust.51104': [20, 35, 10],
  'bearing.linear.lm6uu': [6, 12, 19], 'bearing.linear.lm8uu': [8, 15, 24], 'bearing.linear.lm10uu': [10, 19, 29], 'bearing.linear.lm12uu': [12, 21, 30],
};

describe('the standard library of rolling bearings (brief 148)', () => {
  it('makes a sound module for every bearing, each under an id of its own', () => {
    const parts = bearingParts();
    expect(parts.length).toBeGreaterThan(2000);
    expect(bearingsSkipped()).toEqual([]);
    const ids = new Set<string>();
    for (const part of parts) {
      expect(ids.has(part.def.id), part.def.id).toBe(false);
      ids.add(part.def.id);
      // It survives the gate every module from outside goes through.
      const copy = normalizeModule(JSON.parse(JSON.stringify(part.def)), 'builtin');
      expect(copy.specs).toEqual(part.def.specs);
      expect(part.D, part.designation).toBeGreaterThan(part.d);
      expect(part.def.mass_g, part.designation).toBeGreaterThan(0);
      expect(part.def.ports!.find((port) => port.id === 'bore')!.diameter).toBe(part.d);
      // A rod end is held by its thread, not by a housing.
      if (part.type === 'rod-end') expect(`M${part.def.ports!.find((port) => port.id === 'thread')!.diameter}`).toBe(String(part.def.specs.thread).split('×')[0]);
      else expect(part.def.ports!.find((port) => port.id === 'outer')!.diameter).toBe(part.D);
      // What is drawn stays inside the envelope its standard gives it (a flange excepted): parts are fitted by it.
      for (const primitive of part.def.geometry.primitives) {
        if (primitive.shape.type !== 'tube') continue;
        expect(primitive.shape.innerRadius, part.designation).toBeGreaterThanOrEqual(part.d / 2 - 1e-9);
        expect(Math.abs(primitive.position?.[2] ?? 0) + primitive.shape.height / 2, part.designation).toBeLessThanOrEqual(part.width / 2 + 1e-9);
      }
    }
  });

  it('keeps every bearing the catalogue listed before, under its id and with its size', () => {
    for (const [id, [d, D, B]] of Object.entries(BEFORE)) {
      const def = libraryModule(id);
      expect(def, id).toBeDefined();
      expect([def!.specs.bore_mm, def!.specs.outer_diameter_mm, def!.specs.width_mm ?? def!.specs.height_mm ?? def!.specs.length_mm], id).toEqual([d, D, B]);
      expect(['bore', 'outer', 'face_a', 'face_b'].every((port) => def!.ports!.some((item) => item.id === port)), id).toBe(true);
    }
    // They are what the catalogue shows before anything is searched — the library's own objects, not copies.
    const popular = popularBearings();
    expect(popular.map((def) => def.id).sort()).toEqual(Object.keys(BEFORE).sort());
    for (const def of popular) expect(BUILTIN_CATALOG.find((item) => item.id === def.id)).toBe(def);
    expect(makeLookup(createProject(), () => undefined)('bearing.ball.6204-2rs')?.name).toBe('6204-2RS ball bearing 20×47×14');
  });

  it('holds its series to the ISO 15 dimension plan: the outside diameter and the width the standard gives for the bore', () => {
    let checked = 0;
    for (const part of bearingParts()) {
      const plan = part.series.plan;
      if (!plan || part.closure !== 'open') continue;
      // The second figure of a dimension series is its diameter series: it alone decides the outside diameter.
      const D = (iso15.D as Record<string, Record<string, number>>)[plan[1]]?.[String(part.d)], B = (iso15.B as Record<string, Record<string, number>>)[plan]?.[String(part.d)];
      expect([part.designation, part.D, part.width]).toEqual([part.designation, D, B]);
      checked++;
    }
    expect(checked).toBeGreaterThan(700);
  });

  it('finds a bearing by its designation as people and makers write it', () => {
    const id = (text: string) => bearingByDesignation(text)?.def.id;
    expect(['6204', '6204zz', '6204 ZZ', '6204-2Z', '6204-2RS', '6204 2rs1', '6204DDU', '6204LLU', '6204Z', '6204-RS1'].map(id)).toEqual(['bearing.ball.6204', 'bearing.ball.6204zz', 'bearing.ball.6204zz', 'bearing.ball.6204zz', 'bearing.ball.6204-2rs', 'bearing.ball.6204-2rs', 'bearing.ball.6204-2rs', 'bearing.ball.6204-2rs', 'bearing.ball.6204z', 'bearing.ball.6204rs']);
    // The ISO way of writing the thin series, and a bore that is no multiple of five.
    expect(['61804', '61804-2Z', '618/5', '62/22'].map(id)).toEqual(['bearing.ball.6804', 'bearing.ball.6804zz', 'bearing.ball.685', 'bearing.ball.62-22']);
    // What a maker adds after the designation is not another size …
    expect(['6204 C3', '6204ZZC3', 'NU 204 ECP', 'NJ2205E', '30204 J2/Q'].map(id)).toEqual(['bearing.ball.6204', 'bearing.ball.6204zz', 'bearing.cylindrical.nu204', 'bearing.cylindrical.nj2205', 'bearing.tapered.30204']);
    // … but a digit is, and so is the letter of a contact angle.
    expect(['62045', '7204AC', '7204C', 'nothing', ''].map(id)).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect(['7204A', '7204B'].map((text) => bearingByDesignation(text)?.def.specs.contact_angle_deg)).toEqual([30, 40]);
    expect(designationKey(' 6204 - 2rs1 ')).toBe('62042RS');
    expect(bearingsStarting('620').map((part) => part.basic)).toContain('6209');
    expect(bearingModule('bearing.ball.6204zz')).toBe(bearingModule('bearing.ball.6204zz'));
    expect(bearingModule('bearing.ball.nothing')).toBeUndefined();
  });

  it('says what a table says about shields and seals', () => {
    // A miniature is wider with shields; a size the catalogue lists no sealed version of is not made sealed.
    expect([bearingByDesignation('688')!.width, bearingByDesignation('688ZZ')!.width]).toEqual([4, 5]);
    expect(bearingByDesignation('693ZZ')!.def.mass_g).toBeGreaterThan(bearingByDesignation('693')!.def.mass_g!);
    expect(bearingByDesignation('MR115ZZ')).toBeDefined();
    expect(bearingByDesignation('MR115')?.closure).not.toBe('open');
    expect(bearingByDesignation('6240')).toBeDefined();
    expect(bearingByDesignation('6240ZZ')?.closure ?? 'open').toBe('open');
    expect(bearingByDesignation('16004-2RS')?.closure ?? 'open').toBe('open');
    // A contact seal runs slower than a shield, by the catalogue's own figure.
    const shielded = bearingByDesignation('6204ZZ')!.def.specs, sealed = bearingByDesignation('6204-2RS')!.def.specs;
    expect(sealed.limiting_speed_rpm as number).toBeLessThan(shielded.limiting_speed_rpm as number);
    expect([shielded.seal, sealed.seal, shielded.dynamic_load_N]).toEqual(['ZZ', '2RS', sealed.dynamic_load_N]);
    // A flange is the shielded bearing's own where the table gives one.
    expect(bearingByDesignation('F693ZZ')!.def.specs).toMatchObject({ flange_diameter_mm: 9.5, flange_width_mm: 0.9 });
    expect(bearingByDesignation('NJ204')!.def.specs.axial_load).toBe('one direction, light');
    expect(bearingByDesignation('NU204')!.def.specs.axial_load).toBe('none (floating)');
  });

  it('finds the bearings that fit a place', () => {
    const fits = findBearings({ bore_mm: 8, max_outer_mm: 22, closure: 'zz' });
    expect(fits.map((part) => part.designation)).toEqual(expect.arrayContaining(['608ZZ', '688ZZ', 'F688ZZ', 'MR128ZZ']));
    expect(fits.every((part) => part.d === 8 && part.D <= 22 && part.closure === 'ZZ')).toBe(true);
    expect(fits.map((part) => part.D)).toEqual([...fits.map((part) => part.D)].sort((a, b) => a - b));
    expect(findBearings({ bore_mm: 20, type: 'needle' }).every((part) => /needle/i.test(part.series.noun))).toBe(true);
    expect(findBearings({ bore_mm: 20, min_dynamic_load_N: 30000 }).every((part) => part.C! >= 30000)).toBe(true);
    expect(findBearings({ bore_mm: 20, type: 'tapered' }).map((part) => part.designation)).toContain('30204');
  });

  it('is searched like the catalogue, with the bearing a query names first', () => {
    const ids = (query: string) => searchLibrary({ query }).map((def) => def.id);
    expect(ids('6204 2rs')[0]).toBe('bearing.ball.6204-2rs');
    expect(ids('6204').slice(0, 5)).toEqual(['bearing.ball.6204', 'bearing.ball.6204z', 'bearing.ball.6204zz', 'bearing.ball.6204rs', 'bearing.ball.6204-2rs']);
    expect(ids('20x47x14')).toEqual(expect.arrayContaining(['bearing.ball.6204', 'bearing.ball.7204b', 'bearing.ball.1204', 'bearing.cylindrical.nu204']));
    expect(ids('7204')).toEqual(expect.arrayContaining(['bearing.ball.7204a', 'bearing.ball.7204b']));
    expect(ids('needle 8').length).toBeGreaterThan(0);
    expect(ids('nema17')).toEqual([]);
    expect(searchLibrary({ query: '6204', category: 'motor' })).toEqual([]);
    expect(searchLibrary({ category: 'bearing' }).length).toBe(bearingParts().length);
    expect(searchLibrary({}).length).toBe(bearingParts().length + fastenerParts().length);
    // The plain catalogue search finds the popular ones as before.
    expect(searchModules(BUILTIN_CATALOG, { query: '608' }).map((def) => def.id)).toContain('bearing.ball.608zz');
  });
});
