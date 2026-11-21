import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { MakeGroup, MakeItem } from '@core/build';
import type { Machine } from '@core/workshop';
import { useSliceOf } from '../workshop/SliceBar';
import { PartSpec } from './PartSpec';

vi.mock('@/state/api', () => ({ client: { call: vi.fn() } }));
vi.mock('@/state/store', () => ({ useApp: () => () => {} }));
vi.mock('../workshop/SliceBar', () => ({
  useSlicing: () => ({ ids: new Set(), name: null }),
  useSliceOf: vi.fn(() => ({})),
  SliceLine: () => null,
}));

const item: MakeItem = { moduleId: 'plate', name: 'Plate', file: 'plate', quantity: 1, refs: ['P1'], steps: [], threads: [], fits: [], formats: ['stl'] };
const group: MakeGroup = { shop: '3d-print', process: '3d-print', items: [item], pieces: 1, mass_g: 0 };
const printer = (id: string, name: string): Machine => ({ id, name, kind: 'printer', size: [250, 250, 250], materials: [], calibrations: [] });

it('shows the full printer workflow and tells the user how to enable it with an empty workshop', () => {
  const html = renderToStaticMarkup(<PartSpec item={item} group={group} print={{ printers: [], choose: () => {} }} />);
  expect(html).toContain('3D printer</span></legend>');
  expect(html).toContain('class="bd-link">Add a 3D printer</button> to slice and send prints from here.');
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(4);
  expect(html.match(/Add a 3D printer in Workshop to enable this action/g)).toHaveLength(4);
  for (const label of ['Slice', 'Preview', 'Simulate', 'Send']) expect(html).toMatch(new RegExp(`>\\s*${label}</button>`));
});

it('requires a choice with several printers and enables Slice for the chosen one', () => {
  const printers = [printer('narrow', 'Narrow bed'), printer('wide', 'Wide bed')];
  const render = (target?: Machine) => renderToStaticMarkup(<PartSpec item={item} group={group} print={{ printers, target, choose: () => {} }} />);
  const unselected = render();
  expect(unselected).toContain('<option value="" disabled="" selected="">Choose a 3D printer…</option>');
  expect(unselected.match(/aria-disabled="true"/g)).toHaveLength(4);

  const selected = render(printers[1]);
  expect(selected).toContain('<option value="wide" selected="">Wide bed</option>');
  expect(selected).toContain('Generate G-code for Wide bed');
  expect(selected.match(/aria-disabled="true"/g)).toHaveLength(3);
  expect(selected).toContain('Slice this part for Wide bed first.');
});

it('keeps stale G-code available for inspection and requires a fresh slice to send', () => {
  const target = printer('wide', 'Wide bed');
  vi.mocked(useSliceOf).mockReturnValueOnce({
    why: undefined, stale: true, machine: target,
    result: { moduleId: item.moduleId, machine: target.id, printer: target.name, print: 'Default', filament: 'PETG', path: 'plate.gcode', at: '2026-11-20', key: 'old', options: [], warnings: [] },
  });
  const html = renderToStaticMarkup(<PartSpec item={item} group={group} print={{ printers: [target], target, choose: () => {} }} />);
  expect(html).toContain('title="Inspect the sliced layers"');
  expect(html).toContain('title="Play the toolpath from the first move"');
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(1);
  expect(html).toContain('Slice this part again for Wide bed.');
});
