import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { electricalRole } from './electricalRole';
import { normalizeModule } from './project';

it('classifies real robot devices without confusing regulators, batteries or PCB components', () => {
  const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id)!;
  expect(electricalRole(lookup('motor.servo.ds3218'))).toBe('actuator');
  const battery = BUILTIN_CATALOG.find((def) => def.category === 'power' && def.specs.capacity_mAh)!;
  expect(electricalRole(battery)).toBe('battery');
  expect(electricalRole({ ...battery, electricalRole: undefined, name: 'Imported storage pack', tags: [] })).toBe('battery');
  expect(electricalRole(lookup('power.regulator.lm2596-5v'))).toBe('module');
  expect(electricalRole(lookup('passive.capacitor.c315-100nf-50v'))).toBe('component');
  expect(electricalRole(BUILTIN_CATALOG.find((def) => def.category === 'bearing'))).toBeNull();
});

it('accepts explicit sourced electrical roles and rejects invalid untrusted metadata', () => {
  const module = BUILTIN_CATALOG.find((def) => def.category === 'controller')!;
  expect(electricalRole(normalizeModule({ ...module, electricalRole: 'component' }, 'library'))).toBe('component');
  expect(() => normalizeModule({ ...module, electricalRole: 'off-board' }, 'library')).toThrow(/electricalRole/);
  expect(() => normalizeModule({ ...module, pins: [], electricalRole: 'battery' }, 'library')).toThrow(/pins/);
});
