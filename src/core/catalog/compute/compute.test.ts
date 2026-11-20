import { describe, expect, it } from 'vitest';
import { normalizeModule } from '../../project';
import { BUILTIN_CATALOG } from '../index';
import { COMPUTE } from './index';

/** The computers of the catalogue (brief 217, L1): each passes the gate every module from outside passes, and every figure names its source. */
describe('the computers of the catalogue', () => {
  it('are in the catalogue, each once', () => {
    for (const def of COMPUTE) expect(BUILTIN_CATALOG.filter((m) => m.id === def.id)).toHaveLength(1);
  });

  it.each(COMPUTE.map((def) => [def.id, def] as const))('%s passes the module gate whole', (_id, def) => {
    const back = normalizeModule(JSON.parse(JSON.stringify(def)), 'builtin');
    expect(back.compute).toEqual(def.compute);
    expect(back.pins).toEqual(def.pins);
  });

  it.each(COMPUTE.map((def) => [def.id, def] as const))('%s names the source of every figure it states', (_id, def) => {
    const c = def.compute!;
    for (const block of [c.processor, c.memory, c.accelerator, c.os, c.module, c.power]) if (block) expect(block.source, def.id).toMatch(/\S/);
    for (const figure of c.accelerator?.performance ?? []) {
      expect(figure.source, `${def.id} ${figure.value} ${figure.unit}`).toMatch(/\S/);
      expect(figure.unit).toMatch(/^(TOPS|TFLOPS)$/);
    }
    for (const line of c.interfaces) expect(line.source, `${def.id} ${line.kind}`).toMatch(/\S/);
  });

  it('give a computer its supply, and a 40-pin header in physical order where it has one', () => {
    for (const def of COMPUTE.filter((m) => m.compute!.kind !== 'accelerator')) {
      expect(def.pins?.some((pin) => pin.kind === 'power_in'), def.id).toBe(true);
      if (def.pins!.length < 40) continue;
      // The header starts at its pin 1, 3V3, and holds the standard eight grounds.
      const start = def.pins!.findIndex((pin) => pin.name === '3V3');
      const header = def.pins!.slice(start, start + 40);
      expect(header.map((pin) => pin.name).slice(0, 2), def.id).toEqual(['3V3', '5V']);
      expect(header.filter((pin) => pin.kind === 'ground').length, def.id).toBe(8);
      expect([6, 9, 14, 20, 25, 30, 34, 39].every((n) => header[n - 1].kind === 'ground'), def.id).toBe(true);
    }
  });

  it('keep what is only announced out', () => {
    expect(COMPUTE.some((def) => /T3000|T2000/.test(def.name))).toBe(false);
  });
});
