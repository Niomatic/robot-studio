import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { MakeNext } from './MakeNext';
import { makeProgress } from './makeProgress';

it('says the one thing to do now with its button, over the whole path (brief 203)', () => {
  const html = renderToStaticMarkup(<MakeNext checks={makeProgress({ parts: 2, unsaid: 0, machines: [], printing: { parts: 2, sliced: 0, slicer: 'PrusaSlicer', slicerReady: true } })} act={() => {}} busy={null} />);
  expect(html).toContain('Next step');
  expect(html).toContain('Slice the 2 printed parts');
  // Without a printer there is nothing to slice for: no button, and the path still shows every step.
  expect(html).not.toContain('Slice all');
  for (const label of ['Described', 'Machines', 'Sliced', 'Files']) expect(html).toContain(label);
});

it('says the step is ready, and leads to the folder, once everything is done', () => {
  const html = renderToStaticMarkup(<MakeNext checks={makeProgress({ parts: 1, unsaid: 0, machines: [], written: 'today' })} act={() => {}} busy={null} />);
  expect(html).toContain('Ready to make');
  expect(html).toContain('Show the folder');
});

it('shows what it is doing while it slices', () => {
  const printer = { id: 'm', name: 'MK4' };
  const html = renderToStaticMarkup(<MakeNext checks={makeProgress({ parts: 1, unsaid: 0, machines: [], printing: { parts: 1, sliced: 0, slicer: 'PrusaSlicer', slicerReady: true, printer } })} act={() => {}} busy="Slicing Tibia…" />);
  expect(html).toContain('Slicing Tibia…');
});
