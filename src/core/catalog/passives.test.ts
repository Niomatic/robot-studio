import { describe, expect, it } from 'vitest';
import { boundsSize, geometryBounds } from '../geometry';
import { normalizeModule } from '../project';
import { normalizeSchematicSymbol } from '../symbols';
import { PASSIVES } from './passives';
import { searchModules } from './index';

describe('sourced passive and connector catalog', () => {
  it('finds all capacitor technologies by their standard category and subtype', () => {
    expect(searchModules(PASSIVES, { query: 'capacitor' })).toHaveLength(3);
    expect(searchModules(PASSIVES, { query: 'aluminum capacitor' }).map((def) => def.id)).toEqual(['passive.capacitor.eeu-fr-100uf-35v']);
    expect(searchModules(PASSIVES, { query: 'tantalum 16' }).map((def) => def.id)).toEqual(['passive.capacitor.t350-10uf-16v']);
  });
  it('round-trips serializable data with real pad positions, sourcing and matching symbol terminals', () => {
    expect(new Set(PASSIVES.map((def) => def.id)).size).toBe(PASSIVES.length);
    for (const def of PASSIVES) {
      const copy = normalizeModule(JSON.parse(JSON.stringify(def)), 'builtin');
      expect(copy.schematicSymbol).toEqual(def.schematicSymbol);
      expect(normalizeSchematicSymbol(def.schematicSymbol, def.pins)).toBeDefined();
      expect(def.specs.datasheet_url).toMatch(/^https:\/\/(www\.vishay\.com|search\.kemet\.com|na\.industrial\.panasonic\.com|www\.we-online\.com)\//);
      const size = boundsSize(geometryBounds(def.geometry));
      expect(size.every((value) => Number.isFinite(value) && value > 0)).toBe(true);
      expect(size[0]).toBeLessThanOrEqual(def.footprint!.width);
      expect(size[1]).toBeLessThanOrEqual(def.footprint!.height);
      expect(def.pins!.every((pin) => pin.kind === 'passive' && pin.pos?.every(Number.isFinite))).toBe(true);
    }
  });

  it('distinguishes nonpolar ceramic from aluminum and tantalum without making negative pins ground', () => {
    const capacitors = PASSIVES.filter((def) => def.specs.capacitor_type);
    expect(new Set(capacitors.map((def) => def.specs.capacitor_type))).toEqual(new Set(['ceramic', 'aluminum-electrolytic', 'tantalum']));
    for (const def of capacitors) {
      if (def.specs.polarity === 'polarized') {
        expect(def.schematicSymbol?.kind).toBe('capacitor-polarized');
        expect(def.pins!.find((pin) => pin.id === String(def.specs.positive_pin))?.name).toBe('+');
        expect(def.pins!.find((pin) => pin.id === String(def.specs.negative_pin))?.name).toBe('−');
      } else expect(def.schematicSymbol?.kind).toBe('capacitor');
      expect(Number(def.specs.capacitance_uF)).toBeGreaterThan(0);
      expect(Number(def.specs.rated_voltage_V)).toBeGreaterThan(0);
    }
    expect(new Set(capacitors.map((def) => JSON.stringify(def.geometry))).size).toBe(capacitors.length);
  });
});
