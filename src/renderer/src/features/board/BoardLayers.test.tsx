import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { createProject } from '@core/project';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import { BoardLayers } from './BoardLayers';

it('marks the layer picked out, and ends with All layers, marked when none is (brief 169)', () => {
  const pcb = createProject().pcb, stack = pcbConfiguration(pcb).stackup.stack;
  const render = (patch: Partial<typeof DEFAULT_PCB_VIEW>) => renderToStaticMarkup(<BoardLayers stack={stack} pcb={pcb} view={{ ...DEFAULT_PCB_VIEW, currentLayer: 'top-silk', ...patch }} change={() => {}} select={() => {}} all={() => {}} menu={() => {}} drills={0} />);
  const picked = render({ dimOthers: true });
  expect(picked).toMatch(/pcb-layer-row active"><button class="pcb-layer-name" aria-pressed="true"[^>]*>.*?Top silkscreen/);
  expect(picked).toMatch(/pcb-layer-all "><button class="pcb-layer-name" aria-pressed="false"/);
  // Let go — dimming and single layer mode off —, no layer is marked and All is.
  const all = render({ dimOthers: false, singleLayer: false });
  expect(all).not.toContain('pcb-layer-row active');
  expect(all).toMatch(/pcb-layer-all active"><button class="pcb-layer-name" aria-pressed="true"[^>]*>.*?All layers/);
});
