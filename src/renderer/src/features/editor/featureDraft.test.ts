import { describe, expect, it } from 'vitest';
import { buildTemplateModule } from '@core/templates';
import type { Feature } from '@core/solid';
import { editFeatureList, featureListAt, withFeatures } from './featureDraft';
import { findFeatures } from './featureCatalog';

describe('the part feature editor', () => {
  it('finds the actual rebuild step by dimension, operation family or step number', () => {
    const list: Feature[] = [{ op: 'box', size: [10, 10, 10] }, { op: 'fillet', radius: 1 }, { op: 'chamfer', distance: 2 }, { op: 'fillet', radius: 2 }];
    expect(findFeatures(list, 'r2').map((entry) => entry.i)).toEqual([3]);
    expect(findFeatures(list, 'finishing').map((entry) => entry.i)).toEqual([1, 2, 3]);
    expect(findFeatures(list, '#3')[0].feature).toBe(list[2]);
  });
  it('edits just the selected sub-body without mutating the stored features', () => {
    const box: Feature = { op: 'box', size: [10, 10, 10] };
    const features: Feature[] = [box, { op: 'body', mode: 'cut', features: [box] }];
    const hole: Feature = { op: 'hole', diameter: 2, at: [2, 2, 0] };
    const updated = editFeatureList(features, [1], (list) => [...list, hole]);
    expect(featureListAt(updated, [1])).toEqual([box, hole]);
    expect(featureListAt(features, [1])).toEqual([box]);
    expect(updated[0]).toBe(box);
    expect(updated[1]).toMatchObject({ mode: 'cut' });
  });

  it('retains the design identity, manufacturing and mounting data and asks the kernel to replace stale geometry', () => {
    const source = buildTemplateModule({ template: 'plate' });
    const features: Feature[] = [{ op: 'box', size: [10, 10, 10] }];
    const draft = withFeatures(source, features);
    expect(draft).toMatchObject({ id: source.id, manufacturing: source.manufacturing, ports: source.ports, geometry: { primitives: [] }, solid: { features } });
    expect(draft.parametric).toBeUndefined();
    expect(source.parametric).toBeDefined();
  });
});
