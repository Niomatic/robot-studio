import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GAUGE, GAUGE_LENGTH } from '@core/gauge';
import { localKernel } from '../kernel/Kernel';
import { WorkshopService } from './WorkshopService';

/** The workshop kept on disk for real, and the gauge made by the real kernel: its STL measured triangle by triangle. */

let dataDir: string;
const open = () => new WorkshopService(dataDir, localKernel, join(dataDir, 'exports'));

beforeAll(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-workshop-'));
});
afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('the workshop of this computer', () => {
  it('keeps its machines across restarts, and tells whoever listens when they change', () => {
    const workshop = open();
    let changes = 0;
    workshop.on('change', () => changes++);
    const before = workshop.state;
    const mk4 = workshop.setMachine({ name: 'Prusa MK4', kind: 'printer', size: [250, 210, 220], nozzle_mm: 0.4, materials: ['PETG'] });
    workshop.setMachine({ name: 'Bambu A1', kind: 'printer', size: [256, 256, 256] });
    expect(mk4.id).toBe('prusa-mk4');
    expect(changes).toBe(2);
    // Replaced, never edited in place: a holder of the old state can tell.
    expect(workshop.state).not.toBe(before);
    expect(before.machines).toEqual([]);

    expect(() => workshop.setMachine({ name: 'Prusa MK4', kind: 'printer', size: [1, 1, 1] })).toThrow(/is there already/);
    expect(() => workshop.setMachine({ id: 'prusa-mk4', kind: 'laser', size: [600, 400, 8] })).toThrow(/does not change its kind/);
    expect(workshop.setMachine({ id: 'prusa-mk4', note: 'In the enclosure' })).toMatchObject({ name: 'Prusa MK4', size: [250, 210, 220], note: 'In the enclosure' });

    workshop.choose('3d-print', 'Bambu A1');
    expect(() => workshop.choose('laser-cut', 'bambu-a1')).toThrow(/does not make the parts of "laser-cut"/);
    expect(open().state).toEqual(workshop.state);
    expect(open().state.chosen).toEqual({ '3d-print': 'bambu-a1' });
  });

  it('takes one calibration for each material of a printer: a measurement in place of an estimate', () => {
    const workshop = open();
    const estimate = workshop.setCalibration('prusa-mk4', { material: 'PLA', source: 'estimated', holes: [{ nominal: 4, measured: 3.85 }], note: 'Typical for this printer' });
    expect(estimate.calibration).toMatchObject({ material: 'PLA', source: 'estimated', at: expect.any(String) });
    // A material that is calibrated is one the printer is set up for.
    expect(estimate.machine.materials).toEqual(['PETG', 'PLA']);
    workshop.setCalibration('Prusa MK4', { material: 'pla', source: 'measured', holes: [{ nominal: 4, measured: 3.81 }, { nominal: 8, measured: 7.86 }] });
    expect(workshop.machine('prusa-mk4').calibrations).toMatchObject([{ material: 'pla', source: 'measured', holes: [{ nominal: 4 }, { nominal: 8 }] }]);
    expect(open().machine('prusa-mk4').calibrations).toHaveLength(1);
    expect(() => workshop.removeCalibration('prusa-mk4', 'ABS')).toThrow(/no calibration for "ABS"/);
    expect(workshop.removeCalibration('prusa-mk4', 'PLA').calibrations).toEqual([]);
    expect(() => workshop.machine('ender')).toThrow(/no machine "ender".*prusa-mk4 \(Prusa MK4\)/);
  });

  it('forgets a choice with the machine it named, and opens an unreadable file as an empty workshop', () => {
    const workshop = open();
    expect(workshop.removeMachine('bambu-a1')).toEqual({ removed: 'bambu-a1', name: 'Bambu A1' });
    expect(workshop.state.chosen).toEqual({});
    expect(JSON.parse(readFileSync(join(dataDir, 'workshop.json'), 'utf8')).machines).toHaveLength(1);
    writeFileSync(join(dataDir, 'workshop.json'), '{ not json');
    expect(open().state.machines).toEqual([]);
  });

  it('makes the gauge with the kernel: a plate of its size with the pegs on it', async () => {
    const done = await open().writeGauge(join(dataDir, 'gauge.stl'));
    const stl = readFileSync(done.path);
    const triangles = stl.readUInt32LE(80);
    expect(stl.byteLength).toBe(84 + triangles * 50);
    expect(triangles).toBeGreaterThan(200);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let t = 0; t < triangles; t++) {
      for (let v = 0; v < 3; v++) {
        for (let axis = 0; axis < 3; axis++) {
          const value = stl.readFloatLE(84 + t * 50 + 12 + v * 12 + axis * 4);
          min[axis] = Math.min(min[axis], value);
          max[axis] = Math.max(max[axis], value);
        }
      }
    }
    const size = max.map((n, i) => Math.round((n - min[i]) * 100) / 100);
    expect(size).toEqual([GAUGE_LENGTH, GAUGE.width, GAUGE.thickness + GAUGE.pegHeight]);
    // It lies on the bed.
    expect(min[2]).toBeCloseTo(0);
    expect(done).toMatchObject({ size_mm: [78, 30, 10], holes: [2, 3, 4, 5, 6, 8, 10], pegs: [4, 6, 8, 10] });
  }, 120_000);
});
