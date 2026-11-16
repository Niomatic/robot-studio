import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import { BoardCopperEditBar } from './BoardCopperEditBar';

const base = { gesture: 'drag' as const, active: true, via: false, saving: false, status: 'clear' as const, problems: [], view: DEFAULT_PCB_VIEW, changeView() {}, finish() {}, cancel() {} };

it('shows the native corner-drag collision mode rather than suggesting it can shove', () => {
  const html = renderToStaticMarkup(<BoardCopperEditBar {...base} />);
  expect(html).toContain('Highlight collisions'); expect(html).not.toContain('Copper edit behavior');
  expect(html).not.toContain('Via<'); expect(html).not.toContain('Bend<');
});

it('keeps blocked copper editable while preventing a Finish from its toolbar', () => {
  const html = renderToStaticMarkup(<BoardCopperEditBar {...base} via status="blocked" problems={[{ message: 'Existing connection would be lost.' }]} />);
  expect(html).toMatch(/disabled=""[^>]*>Finish/); expect(html).toContain('Existing connection would be lost.');
  expect(html).toContain('Cancel'); expect(html).toContain('Copper edit behavior');
});
