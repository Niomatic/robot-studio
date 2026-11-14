import { describe, expect, it } from 'vitest';
import { MOTORS } from './catalog/motors';
import { deviceSymbol } from './deviceSymbols';
import { symbolLayout } from './schematic';
import type { ModuleDef } from './types';

describe('actual device symbol ports', () => {
  it('retains every catalog actuator terminal, including servo power and six-pin encoder connections', () => {
    for (const def of MOTORS) {
      const graphic = deviceSymbol({ ...def, id: 'user.imported-motor' })!;
      expect(graphic.device).toBe('actuator');
      expect(graphic.primitives.some((shape) => shape.type === 'circle')).toBe(true);
      expect(graphic.pins.map((pin) => pin.pinId).sort()).toEqual(def.pins!.map((pin) => pin.id).sort());
      expect(new Set(graphic.pins.map((pin) => `${pin.x},${pin.y}`)).size).toBe(def.pins!.length);
      for (const pin of graphic.pins) {
        expect(pin.x % 20).toBe(0); expect(pin.y % 20).toBe(0);
        expect(graphic.primitives.some((shape) => shape.type === 'line' && ((shape.x1 === pin.x && shape.y1 === pin.y) || (shape.x2 === pin.x && shape.y2 === pin.y)))).toBe(true);
      }
      const layout = symbolLayout(def, new Set([def.pins![0].id]));
      expect(layout.pins).toHaveLength(def.pins!.length);
      expect(layout.device).toBe('actuator');
      expect(graphic.source.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(deviceSymbol(MOTORS.find((def) => def.specs.encoder_ppr)!)!.caption).toBe('DC motor + encoder');
  });

  it('keeps unknown six/eight-wire motor pins without inventing winding connections or connector numbers', () => {
    for (const count of [6, 8]) {
      const def: ModuleDef = { ...MOTORS[0], pins: Array.from({ length: count }, (_, i) => ({ id: `WIRE_${i}`, name: `Wire ${i}`, kind: 'passive' })) };
      const graphic = deviceSymbol(def)!;
      expect(graphic.pins.map((pin) => pin.pinId)).toEqual(def.pins!.map((pin) => pin.id));
      // Each bank lead ends locally. No primitive claims which external wires share a coil.
      expect(graphic.primitives.filter((shape) => shape.type === 'line' && (shape.x1 === 0 || shape.x1 === graphic.width))).toHaveLength(count);
    }
  });

  it('maps the real positive battery role to the long plate regardless of source array order', () => {
    const battery: ModuleDef = { ...MOTORS[0], category: 'power', electricalRole: 'battery', pins: [{ id: '-', name: 'Negative', kind: 'ground' }, { id: '+', name: 'Positive', kind: 'power_out' }] };
    expect(deviceSymbol(battery)!.pins).toEqual([{ pinId: '+', x: 40, y: 0, side: 'top' }, { pinId: '-', x: 40, y: 100, side: 'bottom' }]);
    expect(symbolLayout(battery).bounds.x1).toBeGreaterThanOrEqual(80 + 'Positive'.length * 8.4);
    expect(deviceSymbol({ ...battery, electricalRole: undefined, specs: {}, category: 'driver' })).toBeUndefined();
    const auxiliary = deviceSymbol({ ...battery, pins: [...battery.pins!, { id: 'TEMP', name: 'Temperature', kind: 'output' }] })!;
    expect(auxiliary.pins.map((pin) => pin.pinId)).toContain('TEMP');
    expect(auxiliary.pins).toHaveLength(3);
  });
});
