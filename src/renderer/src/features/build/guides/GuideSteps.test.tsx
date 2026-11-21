import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { GuideSteps } from './GuideSteps';

it('shows each guide step and puts the project note and image only on their selected step', () => {
  const phases = [
    { title: 'Locate the pocket', description: 'Find the opening.' },
    { title: 'Check the fit', description: 'Confirm the thread is aligned.' },
  ];
  const details = [{ phase: 2, text: 'Check the slot from the motor side.', images: [
    { alt: 'The motor side of the bracket', dataUrl: 'data:image/png;base64,eA==', caption: 'Align to the pivot.' },
  ] }];
  const first = renderToStaticMarkup(<GuideSteps phases={phases} details={details} current={0} playing={false} select={() => {}} />);
  expect(first).toContain('Check the fit');
  expect(first).toContain('Find the opening.');
  expect(first).not.toContain('Check the slot from the motor side.');
  const second = renderToStaticMarkup(<GuideSteps phases={phases} details={details} current={1} playing={false} note="Check the drawing." select={() => {}} />);
  expect(second.match(/aria-current="step"/g)).toHaveLength(1);
  expect(second).toContain('Confirm the thread is aligned.');
  expect(second).toContain('Check the slot from the motor side.');
  expect(second).toContain('alt="The motor side of the bracket"');
  expect(second).toContain('Align to the pivot.');
  expect(second).toContain('Check the drawing.');
  expect(second).not.toContain('Find the opening.');
});
