import { expect, it } from 'vitest';
import { ADAFRUIT_PCA9685_815 } from '@core/catalog/pcbModules/pca9685';
import { normalizeModule } from '@core/project';
import { moduleSchema } from './schemas';

it('preserves actual sourced carrier geometry and off-board terminals across MCP validation', () => {
  const source = structuredClone(ADAFRUIT_PCA9685_815);
  const parsed = moduleSchema.parse({ ...source, id: 'custom.precise-carrier' });
  const normalized = normalizeModule(parsed, 'project');
  expect(normalized.footprint).toEqual(source.footprint);
  expect(normalized.footprint!.pads).toHaveLength(6);
  expect(normalized.footprint!.offboardPins).toHaveLength(16);
  expect(normalized.footprint!.pads!.map(pad => pad.number)).toEqual(['JP3.1', 'JP3.2', 'JP3.3', 'JP3.4', 'JP3.5', 'JP3.6']);
  expect(() => moduleSchema.parse({ ...parsed, footprint: { ...parsed.footprint, path: 'arbitrary.step' } })).toThrow();
  const malformed = structuredClone(parsed); malformed.footprint!.pads![0].pinId = 'missing';
  expect(() => normalizeModule(malformed, 'project')).toThrow(/unknown logical pin/);
});
