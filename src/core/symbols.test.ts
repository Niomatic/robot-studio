import { describe, expect, it } from 'vitest';
import { normalizeSchematicSymbol, symbolGraphic, type SchematicSymbolKind } from './symbols';

const kinds: SchematicSymbolKind[] = ['resistor', 'capacitor', 'capacitor-polarized', 'connector-2', 'connector-3'];
const pins = [{ id: '1' }, { id: '2' }];

describe('standard schematic symbols', () => {
  it('keeps generic modules opt-in and rejects unsafe or unrecognized symbol data', () => {
    expect(normalizeSchematicSymbol(undefined)).toBeUndefined();
    for (const raw of [null, [], 'resistor', { kind: '__proto__', value: 'bad' }, { kind: 'resistor', value: '' }, { kind: 'resistor', value: 'x'.repeat(81) }, { kind: 'resistor', value: '10k\nforged' }, { kind: 'resistor', value: Infinity }]) {
      expect(() => normalizeSchematicSymbol(raw, pins)).toThrow();
    }
    expect(normalizeSchematicSymbol({ kind: 'resistor', value: ' 10 kΩ ' }, pins)).toEqual({ kind: 'resistor', value: '10 kΩ' });
  });

  it('requires exact real pin IDs, including connector third pins, independent of array order', () => {
    for (const invalid of [[{ id: '+' }, { id: '-' }], [{ id: '1' }, { id: '1' }], [{ id: '1' }], [...pins, { id: '3' }]]) {
      expect(() => normalizeSchematicSymbol({ kind: 'capacitor-polarized', value: '10 µF' }, invalid)).toThrow(/exactly/);
    }
    expect(normalizeSchematicSymbol({ kind: 'capacitor-polarized', value: '10 µF' }, [...pins].reverse())).toBeDefined();
    expect(() => normalizeSchematicSymbol({ kind: 'connector-3', value: '1×3' }, pins)).toThrow(/1, 2, 3/);
  });

  it.each(kinds)('%s has finite bounded strokes and every connection lands on a drawn lead', (kind) => {
    const graphic = symbolGraphic(kind);
    expect(graphic.source.license).toContain('CC-BY-SA-4.0');
    expect(graphic.source.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
    for (const shape of graphic.primitives) {
      expect(Object.values(shape).filter((n) => typeof n === 'number').every(Number.isFinite)).toBe(true);
      const box = shape.type === 'rect' ? [shape.x, shape.y, shape.x + shape.width, shape.y + shape.height] : shape.type === 'circle' ? [shape.cx - shape.radius, shape.cy - shape.radius, shape.cx + shape.radius, shape.cy + shape.radius] : [shape.x1, shape.y1, shape.x2, shape.y2];
      expect(Math.min(box[0], box[2])).toBeGreaterThanOrEqual(0);
      expect(Math.max(box[0], box[2])).toBeLessThanOrEqual(graphic.width);
      expect(Math.min(box[1], box[3])).toBeGreaterThanOrEqual(0);
      expect(Math.max(box[1], box[3])).toBeLessThanOrEqual(graphic.height);
    }
    for (const pin of graphic.pins) {
      expect(pin.x % 20).toBe(0); expect(pin.y % 20).toBe(0);
      expect(graphic.primitives.some((shape) => shape.type === 'line' && ((shape.x1 === pin.x && shape.y1 === pin.y) || (shape.x2 === pin.x && shape.y2 === pin.y)))).toBe(true);
    }
  });
});
