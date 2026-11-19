import { describe, expect, it } from 'vitest';
import { shopMachines, stepStatus, tooBig, type BuildPlan, type MakeGroup, type MakeItem } from './build';
import { GAUGE, GAUGE_LENGTH, gaugeFeatures, gaugeMarks } from './gauge';
import { setAddonSlicers } from './slicing';
import { asMade, calibrationFor, calibrationText, compensation, fitOf, machineFor, normalizeCalibration, normalizeMachine, normalizeWorkshop, type Machine, type Workshop } from './workshop';

const printer = (size = [250, 210, 220]): Machine => normalizeMachine({ name: 'Prusa MK4', kind: 'printer', size, nozzle_mm: 0.4, materials: ['PETG'] });

describe('a machine of the workshop', () => {
  it('is held to its kind: what it holds, and what belongs to it', () => {
    expect(printer()).toEqual({ id: 'prusa-mk4', name: 'Prusa MK4', kind: 'printer', size: [250, 210, 220], nozzle_mm: 0.4, materials: ['PETG'], calibrations: [] });
    expect(() => normalizeMachine({ name: 'Lathe', kind: 'lathe', size: [180, 300, 5] })).toThrow(/\[Swing Ø, Between centres\]/);
    expect(() => normalizeMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 8], nozzle_mm: 0.4 })).toThrow(/nozzle_mm belongs to a 3D printer/);
    expect(() => normalizeMachine({ name: ' ', kind: 'mill', size: [300, 200, 80] })).toThrow(/needs a name/);
    expect(() => normalizeMachine({ name: 'X', kind: 'forge', size: [1, 1, 1] })).toThrow(/printer, laser, mill, lathe/);
    // A change keeps what it does not name, its calibrations too.
    const calibrated = { ...printer(), calibrations: [normalizeCalibration({ material: 'PETG', source: 'measured', holes: [{ nominal: 4, measured: 3.8 }] })] };
    expect(normalizeMachine({ id: 'prusa-mk4', name: 'The Prusa' }, calibrated)).toMatchObject({ name: 'The Prusa', size: [250, 210, 220], calibrations: [{ material: 'PETG' }] });
    expect(() => normalizeMachine({ name: 'Mill', kind: 'mill', size: [300, 200, 80], calibrations: calibrated.calibrations })).toThrow(/Only a 3D printer is calibrated/);
  });

  it('keeps the bed plate a printer is said to carry: one of the plates a slicer in effect names, and a printer\'s alone', () => {
    // No slicer on this computer names plates (PrusaSlicer has none): a plate cannot be said, and why is said.
    setAddonSlicers([]);
    expect(() => normalizeMachine({ id: 'prusa-mk4', plate: 'High Temp Plate' }, printer())).toThrow(/none of the slicers on this computer does \(OrcaSlicer does: it comes as an add-on/);
    // With a slicer that names plates in effect — an add-on's —, its plates are the words.
    setAddonSlicers([{ id: 'orcaslicer', name: 'OrcaSlicer', what: 'A second slicer.', compensation: 'two', plates: [{ name: 'Textured PEI Plate', is: 'rough' }, { name: 'High Temp Plate', is: 'smooth' }, { name: 'Cool Plate', is: 'cool' }] }]);
    const plated = normalizeMachine({ id: 'prusa-mk4', plate: 'High Temp Plate' }, printer());
    expect(plated.plate).toBe('High Temp Plate');
    // A change that does not name it keeps it; null takes it away.
    expect(normalizeMachine({ id: 'prusa-mk4', name: 'The Prusa' }, plated).plate).toBe('High Temp Plate');
    expect(normalizeMachine({ id: 'prusa-mk4', plate: null }, plated).plate).toBeUndefined();
    expect(() => normalizeMachine({ id: 'prusa-mk4', plate: 'Glass' }, printer())).toThrow(/plate is the bed plate on a 3D printer: one of Textured PEI Plate/);
    expect(() => normalizeMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 8], plate: 'Cool Plate' })).toThrow(/plate is the bed plate on a 3D printer/);
    // The add-on taken out: the plate a printer has is kept — carried over by a change that does not name it, and
    // read from the workshop's own file —, and cannot be said anew.
    setAddonSlicers([]);
    expect(normalizeMachine({ id: 'prusa-mk4', name: 'The Prusa' }, plated).plate).toBe('High Temp Plate');
    expect(normalizeMachine(plated, undefined, true).plate).toBe('High Temp Plate');
    expect(() => normalizeMachine({ id: 'prusa-mk4', plate: 'Cool Plate' }, plated)).toThrow(/none of the slicers on this computer does/);
  });

  it('opens what is well-formed of a workshop file, and forgets a choice that names nothing', () => {
    const raw = { machines: [printer(), { name: 'broken' }, printer()], chosen: { '3d-print': 'prusa-mk4', 'laser-cut': 'prusa-mk4', 'cnc-mill': 'gone' } };
    const workshop = normalizeWorkshop(raw);
    expect(workshop.machines.map((m) => m.id)).toEqual(['prusa-mk4']);
    expect(workshop.chosen).toEqual({ '3d-print': 'prusa-mk4' });
    expect(normalizeWorkshop(undefined)).toEqual({ machines: [], chosen: {} });
  });
});

describe('whether a part fits its machine', () => {
  it('lies a printed part flat, and says when it only stands or does not fit at all', () => {
    expect(fitOf([100, 60, 20], printer())).toEqual({ fits: 'yes' });
    // The hexapod's top plate, 242 × 212 × 4: too wide to lie on a 250 × 210 bed, but it stands in it.
    expect(fitOf([242, 212, 4], printer())).toMatchObject({ fits: 'upright', text: expect.stringContaining('only standing on a smaller face') });
    expect(fitOf([242, 212, 4], printer([256, 256, 256]))).toEqual({ fits: 'yes' });
    expect(fitOf([400, 30, 30], printer())).toMatchObject({ fits: 'no', text: expect.stringContaining('any way round') });
  });

  it('holds a sheet part to the bed and the thickest sheet, a turned part to the swing and the length', () => {
    const laser = normalizeMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 8], kerf_mm: 0.2 });
    expect(fitOf([5, 580, 390], laser).fits).toBe('yes');
    expect(fitOf([3, 700, 100], laser)).toMatchObject({ fits: 'no', text: expect.stringContaining('larger than the 600 × 400 mm bed') });
    expect(fitOf([10, 100, 100], laser)).toMatchObject({ fits: 'no', text: expect.stringContaining('10 mm thick') });
    const lathe = normalizeMachine({ name: 'Lathe', kind: 'lathe', size: [180, 300] });
    expect(fitOf([40, 250, 40], lathe).fits).toBe('yes');
    expect(fitOf([40, 350, 40], lathe).fits).toBe('no');
    // A block is clamped any way round on a mill.
    const mill = normalizeMachine({ name: 'Mill', kind: 'mill', size: [300, 200, 80] });
    expect(fitOf([70, 250, 150], mill).fits).toBe('yes');
  });

  it('takes the machine chosen for a shop, else the first that serves it', () => {
    const second = normalizeMachine({ id: 'bambu', name: 'Bambu', kind: 'printer', size: [256, 256, 256] });
    const workshop: Workshop = { machines: [printer(), second], chosen: {} };
    expect(machineFor(workshop, '3d-print')?.id).toBe('prusa-mk4');
    expect(machineFor({ ...workshop, chosen: { '3d-print': 'bambu' } }, '3d-print')?.id).toBe('bambu');
    expect(machineFor(workshop, 'laser-cut')).toBeUndefined();
  });
});

describe('a printer\'s calibration', () => {
  const cal = normalizeCalibration({ material: 'PETG', source: 'measured', holes: [{ nominal: 8, measured: 7.86 }, { nominal: 4, measured: 3.8 }], outsides: [{ nominal: 10, measured: 10.04 }] });

  it('is checked as a whole, and sorted', () => {
    expect(cal.holes.map((h) => h.nominal)).toEqual([4, 8]);
    expect(() => normalizeCalibration({ material: 'PETG', source: 'measured' })).toThrow(/at least one size/);
    expect(() => normalizeCalibration({ material: 'PETG', source: 'guessed', holes: [{ nominal: 4, measured: 3.8 }] })).toThrow(/"measured".*"estimated"/);
    expect(() => normalizeCalibration({ material: 'PETG', source: 'measured', holes: [{ nominal: 4, measured: 2 }] })).toThrow(/too far off/);
    expect(() => normalizeCalibration({ material: '', source: 'measured', holes: [{ nominal: 4, measured: 3.8 }] })).toThrow(/one material/);
  });

  it('says what a size comes out as: between two measured sizes, and beyond them', () => {
    expect(asMade(cal.holes, 4)).toBeCloseTo(3.8);
    expect(asMade(cal.holes, 6)).toBeCloseTo(5.83); // half-way between −0.20 and −0.14
    expect(asMade(cal.holes, 3)).toBeCloseTo(2.8);
    expect(asMade(cal.holes, 12)).toBeCloseTo(11.86);
    expect(asMade([], 4)).toBeUndefined();
  });

  it('comes to one number for the slicer for holes and one for outsides, and a sentence', () => {
    expect(compensation(cal)).toEqual({ hole_mm: 0.17, outside_mm: -0.04 });
    expect(calibrationText(cal)).toBe('holes come out 0.17 mm small, outsides come out 0.04 mm large (measured)');
    expect(calibrationFor({ ...printer(), calibrations: [cal] }, 'petg')).toBe(cal);
  });
});

describe('the calibration gauge', () => {
  it('has every hole and peg on the plate, clear of each other and of the edges', () => {
    const marks = gaugeMarks();
    expect(marks.filter((m) => m.kind === 'hole').map((m) => m.diameter)).toEqual([...GAUGE.holes]);
    expect(marks.filter((m) => m.kind === 'peg').map((m) => m.diameter)).toEqual([...GAUGE.pegs]);
    for (const m of marks) {
      expect(Math.abs(m.x) + m.diameter / 2, `${m.kind} ${m.diameter}`).toBeLessThanOrEqual(GAUGE_LENGTH / 2 - 3);
      expect(Math.abs(m.y) + m.diameter / 2, `${m.kind} ${m.diameter}`).toBeLessThanOrEqual(GAUGE.width / 2 - 3);
      for (const other of marks) if (other !== m) expect(Math.hypot(m.x - other.x, m.y - other.y) - (m.diameter + other.diameter) / 2, `${m.kind} ${m.diameter} and ${other.kind} ${other.diameter}`).toBeGreaterThanOrEqual(2);
    }
    // The smallest hole is at the corner that is cut off.
    expect(marks[0]).toMatchObject({ kind: 'hole', diameter: 2 });
    expect(marks[0].x).toBeLessThan(0);
    expect(gaugeFeatures().filter((f) => f.op === 'hole')).toHaveLength(GAUGE.holes.length);
  });
});

describe('the made parts against the workshop', () => {
  const item = (name: string, size: [number, number, number]): MakeItem => ({ moduleId: `t.${name}`, name, quantity: 1, refs: ['P1'], steps: [], threads: [], fits: [], formats: ['stl'], file: name, size_mm: size });
  const group: MakeGroup = { shop: '3d-print', process: '3d-print', material: 'PETG', items: [item('plate', [242, 212, 4]), item('arm', [80, 20, 10]), item('beam', [400, 30, 30])], pieces: 3, mass_g: 0 };
  const plan = { make: [group, { ...group, shop: 'pcb', process: 'pcb', items: [item('board', [160, 100, 2])] }] } as unknown as BuildPlan;

  it('tells each shop its machine, the parts that do not fit it, and what it is not set up for', () => {
    expect(shopMachines(plan.make, { machines: [], chosen: {} })).toMatchObject([{ shop: '3d-print', choices: [], parts: [] }]);
    const cal = normalizeCalibration({ material: 'PETG', source: 'estimated', holes: [{ nominal: 4, measured: 3.85 }] });
    const [shop] = shopMachines(plan.make, { machines: [{ ...printer(), materials: ['PLA'], calibrations: [cal] }], chosen: {} });
    expect(shop.parts.map((p) => [p.name, p.fit.fits])).toEqual([['plate', 'upright'], ['arm', 'yes'], ['beam', 'no']]);
    expect(shop.unknownMaterials).toEqual(['PETG']);
    expect(shop.calibrations).toEqual([cal]);
    expect(tooBig([shop])).toMatchObject([{ part: 'beam', machine: 'Prusa MK4' }]);
  });

  it('keeps the make step amber while a part fits no machine of the workshop', () => {
    const full = { ...plan, make: [group], boards: [] } as BuildPlan;
    expect(stepStatus('make', full, [], null).state).toBe('ready');
    expect(stepStatus('make', full, [], null, { machines: [printer()], chosen: {} })).toMatchObject({ state: 'todo', summary: expect.stringContaining('1 too large'), verdict: expect.stringContaining('beam does not fit Prusa MK4') });
    expect(stepStatus('make', full, [], null, { machines: [printer([420, 420, 480])], chosen: {} }).state).toBe('ready');
  });
});
