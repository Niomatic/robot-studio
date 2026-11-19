import { describe, expect, it } from 'vitest';
import { ELECTRICAL_RULES, reviewElectrical, voltsOfName } from './electricalReview';
import { createProject } from './project';
import type { ModuleDef, Net, PartInstance, PinDef, PinRef, Project } from './types';

const pin = (id: string, kind: PinDef['kind'], extra: Partial<PinDef> = {}): PinDef => ({ id, name: id, kind, ...extra });
const def = (id: string, category: ModuleDef['category'], pins: PinDef[], extra: Partial<ModuleDef> = {}): ModuleDef => ({ id, name: id, category, domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins, ...extra } as ModuleDef);

const MODULES: Record<string, ModuleDef> = Object.fromEntries([
  def('reg5', 'power', [pin('OUT', 'power_out', { voltage: 5 }), pin('GND', 'ground')], { specs: { max_current_A: 1 } }),
  def('reg33', 'power', [pin('OUT', 'power_out', { voltage: 3.3 }), pin('GND', 'ground')]),
  def('reg12', 'power', [pin('OUT', 'power_out', { voltage: 12 }), pin('GND', 'ground')]),
  def('mcu33', 'controller', [pin('3V3', 'power_in', { vmin: 3, vmax: 3.6 }), pin('GND', 'ground'), pin('D2', 'input'), pin('SDA', 'io', { functions: ['I2C_SDA'] })], { programmable: { platform: 'esp32', logicVoltage: 3.3 } }),
  def('ard5', 'controller', [pin('5V', 'power_in', { vmin: 4.5, vmax: 5.5 }), pin('GND', 'ground'), pin('D3', 'output')], { programmable: { platform: 'arduino-avr', logicVoltage: 5 } }),
  def('component.chip', 'sensor', [pin('VDD', 'power_in'), pin('GND', 'ground'), pin('EN', 'input'), pin('SDA', 'io', { functions: ['I2C_SDA'] })], { refPrefix: 'U' }),
  def('cap', 'passive', [pin('1', 'passive'), pin('2', 'passive')], { refPrefix: 'C', specs: { rated_voltage_V: 6.3 } }),
  def('res', 'passive', [pin('1', 'passive'), pin('2', 'passive')], { refPrefix: 'R' }),
  def('servo', 'motor', [pin('V+', 'power_in', { vmin: 4.8, vmax: 6.8 }), pin('GND', 'ground'), pin('SIG', 'input')], { specs: { rated_current_A: 0.6, stall_current_A: 2.5 } }),
].map((item) => [item.id, item]));
const lookup = (id: string) => MODULES[id];

/** A design of parts { id: module } and nets { name: ["PART.PIN"] }. */
function design(parts: Record<string, string>, nets: Record<string, string[]>, change?: (p: Project) => void): Project {
  const p = createProject('Review');
  p.parts = Object.entries(parts).map(([id, moduleId]): PartInstance => ({ id, moduleId, name: id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  p.nets = Object.entries(nets).map(([name, pins], i): Net => ({ id: `N${i}`, name, nodes: pins.map((text): PinRef => ({ partId: text.split('.')[0], pinId: text.split('.')[1] })) }));
  change?.(p);
  return p;
}
const found = (p: Project, rule: string) => reviewElectrical(p, lookup).issues.filter((issue) => issue.rule === rule);

describe('the electrical review (brief 196, B)', () => {
  it('reads a voltage from a supply\'s name, and from nothing else', () => {
    expect([voltsOfName('+3V3'), voltsOfName('+5V'), voltsOfName('12V'), voltsOfName('+3.3V'), voltsOfName('VBAT'), voltsOfName('GND')]).toEqual([3.3, 5, 12, 3.3, null, null]);
  });

  it('finds a supply input given more than it takes, and two supplies of different voltages on one rail', () => {
    expect(found(design({ PS1: 'reg5', U1: 'mcu33' }, { '+5V': ['PS1.OUT', 'U1.3V3'], GND: ['PS1.GND', 'U1.GND'] }), 'supply.range')).toEqual([expect.objectContaining({ severity: 'error', pins: ['U1.3V3'] })]);
    expect(found(design({ PS1: 'reg5', PS2: 'reg33' }, { RAIL: ['PS1.OUT', 'PS2.OUT'] }), 'supply.mixed')).toEqual([expect.objectContaining({ severity: 'error', parts: ['PS1', 'PS2'] })]);
    // A rail with no source, whose name says 5 V, is said less firmly.
    expect(found(design({ U1: 'mcu33' }, { '+5V': ['U1.3V3'] }), 'supply.range')).toEqual([expect.objectContaining({ severity: 'warning' })]);
  });

  it('finds a 5 V output into a 3.3 V input, and the level of an I²C line from its pull-up\'s rail', () => {
    const level = design({ A: 'ard5', U1: 'mcu33', PS1: 'reg5', PS2: 'reg33' }, { '+5V': ['PS1.OUT', 'A.5V'], '+3V3': ['PS2.OUT', 'U1.3V3'], SIG: ['A.D3', 'U1.D2'] });
    expect(found(level, 'logic.level')).toEqual([expect.objectContaining({ severity: 'warning', pins: ['U1.D2'], nets: ['SIG'] })]);
    const bus = design({ U1: 'mcu33', R1: 'res', PS1: 'reg5', PS2: 'reg33' }, { '+5V': ['PS1.OUT', 'R1.2'], '+3V3': ['PS2.OUT', 'U1.3V3'], SDA: ['U1.SDA', 'R1.1'] });
    expect(found(bus, 'logic.level')).toEqual([expect.objectContaining({ pins: ['U1.SDA'] })]);
    expect(found(bus, 'logic.level')[0].message).toMatch(/R1 to \+5V/);
  });

  it('asks an I²C line for its pull-up: a fault between bare chips, a note where a bought module may carry its own', () => {
    expect(found(design({ U5: 'component.chip', U6: 'component.chip' }, { SDA: ['U5.SDA', 'U6.SDA'] }), 'i2c.pullup')).toEqual([expect.objectContaining({ severity: 'warning' })]);
    expect(found(design({ U5: 'component.chip', U1: 'mcu33' }, { SDA: ['U5.SDA', 'U1.SDA'] }), 'i2c.pullup')).toEqual([expect.objectContaining({ severity: 'info' })]);
    expect(found(design({ U5: 'component.chip', U6: 'component.chip', R1: 'res', PS: 'reg33' }, { SDA: ['U5.SDA', 'U6.SDA', 'R1.1'], '+3V3': ['PS.OUT', 'R1.2'] }), 'i2c.pullup')).toEqual([]);
  });

  it('asks a bare chip for its decoupling capacitor and its enable pin, and a capacitor for its rating', () => {
    const bare = { U5: 'component.chip', PS: 'reg33' }, nets = { '+3V3': ['PS.OUT', 'U5.VDD'], GND: ['PS.GND', 'U5.GND'] };
    expect(found(design(bare, nets), 'supply.decoupling')).toEqual([expect.objectContaining({ pins: ['U5.VDD'] })]);
    expect(found(design({ ...bare, C1: 'cap' }, { '+3V3': [...nets['+3V3'], 'C1.1'], GND: [...nets.GND, 'C1.2'] }), 'supply.decoupling')).toEqual([]);
    expect(found(design(bare, nets), 'pin.control_open')).toEqual([expect.objectContaining({ pins: ['U5.EN'] })]);
    expect(found(design(bare, nets, (p) => { p.parts[0].schematic = { x: 0, y: 0, noConnect: ['EN'] }; }), 'pin.control_open')).toEqual([]);
    // 6.3 V rated: across 12 V it fails, across 5 V it is past its derating.
    expect(found(design({ PS: 'reg12', C1: 'cap' }, { '+12V': ['PS.OUT', 'C1.1'], GND: ['PS.GND', 'C1.2'] }), 'capacitor.rating')).toEqual([expect.objectContaining({ severity: 'error' })]);
    expect(found(design({ PS: 'reg5', C1: 'cap' }, { '+5V': ['PS.OUT', 'C1.1'], GND: ['PS.GND', 'C1.2'] }), 'capacitor.rating')).toEqual([]);
  });

  it('adds up what a rail\'s loads say they draw against what its supply may give', () => {
    const two = design({ PS: 'reg5', M1: 'servo', M2: 'servo' }, { '+5V': ['PS.OUT', 'M1.V+', 'M2.V+'] });
    expect(found(two, 'rail.current')).toEqual([expect.objectContaining({ severity: 'warning' })]);
    expect(found(design({ PS: 'reg5', M1: 'servo' }, { '+5V': ['PS.OUT', 'M1.V+'] }), 'rail.current')).toEqual([expect.objectContaining({ severity: 'info' })]);
    expect(reviewElectrical(two, lookup).rails).toEqual([expect.objectContaining({ net: '+5V', volts: 5, from: 'source', sources: [{ pin: 'PS.OUT', volts: 5, limitA: 1 }], loads: 2 })]);
  });

  it('lists its rules, each saying what it looks for, and runs them all when one fails', () => {
    expect(ELECTRICAL_RULES.map((rule) => rule.id)).toEqual(['supply.mixed', 'supply.range', 'logic.level', 'capacitor.rating', 'i2c.pullup', 'supply.decoupling', 'pin.control_open', 'rail.current']);
    const broken = { id: 'broken', title: 'Broken', what: 'A rule that fails.', check: () => { throw new Error('no'); } };
    const out = reviewElectrical(design({ PS: 'reg5', U1: 'mcu33' }, { '+5V': ['PS.OUT', 'U1.3V3'] }), lookup, [broken, ...ELECTRICAL_RULES]);
    expect(out.issues.map((issue) => issue.rule)).toEqual(['supply.range', 'broken']);
  });
});
