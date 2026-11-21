import { describe, expect, it } from 'vitest';
import { normalizeFeatures } from '@core/solid';
import { buildTemplateModule } from '@core/templates';
import { evaluate } from './evaluate';
import { localKernel } from './Kernel';
import { loadOcct } from './occt';

describe('Bent flange starting shape', () => {
  it.each([
    [40, 32, 26, 2, 3],
    [24, 49, 17, 1.25, 6.75],
  ])('fuses two flanges and the exact bend for %j mm width', async (width, base, upright, thickness, inside) => {
    const module = buildTemplateModule({
      template: 'bent_flange',
      params: { width, base_length: base, upright_length: upright, thickness, inside_radius: inside },
    });
    const features = normalizeFeatures(module.solid!.features);
    const r = await loadOcct();
    const shape = await evaluate(r, features, {});
    expect([...r.iterTopo(shape.wrapped, 'solid')]).toHaveLength(1);
    expect(shape.faces.filter((face) => face.geomType === 'CYLINDRE')).toHaveLength(2);

    const outside = inside + thickness;
    const { derived } = await localKernel.build(features, {});
    expect(derived.bounds).toEqual({ min: [0, -width / 2, 0], max: [outside + base, width / 2, outside + upright] });
    expect(derived.volume_mm3).toBeCloseTo(width * (thickness * (base + upright) + Math.PI * (outside ** 2 - inside ** 2) / 4), 2);
    expect(module.manufacturing).toEqual({ process: 'sheet-metal', material: 'Aluminium 6061' });
  });

  it('accepts an explicit process in place of the template recommendation', () => {
    const module = buildTemplateModule({ template: 'bent_flange', material: 'petg', process: '3d-print' });
    expect(module.manufacturing).toEqual({ process: '3d-print', material: 'PETG' });
  });
});
