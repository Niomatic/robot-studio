import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { BuyLine } from '@core/build';

vi.mock('@/features/robot/fromParts', () => ({ showPartsInRobot: vi.fn() }));
vi.mock('@/state/store', () => ({
  useLookup: () => (id: string) => id === 'fixture.driver' ? { description: 'Motor driver', specs: { mpn: 'D-123' } } : undefined,
}));

import { BuyPartDetails } from './BuyPartDetails';

it('shows actual identity fields and every designator, with optional purchase information', () => {
  const refs = Array.from({ length: 20 }, (_, i) => `U${2 * i + 1}`);
  const line: BuyLine = { moduleId: 'fixture.driver', name: 'Driver', group: 'electronics', quantity: refs.length, refs, manufacturer: 'Fixture', standard: 'Test standard' };
  const details = renderToStaticMarkup(<BuyPartDetails line={line} purchase={<span>Checked purchase source</span>} />);
  expect(details).toContain('Motor driver');
  expect(details).toContain('D-123');
  expect(details).toContain('Test standard');
  expect(details).toContain(refs.join(', '));
  expect(details).toContain('Show in Robot');
  expect(details).toContain('Checked purchase source');
});

it('omits missing identity and purchase fields', () => {
  const line: BuyLine = { moduleId: 'fixture.other', name: 'Spare', group: 'electronics', quantity: 1, refs: ['U1'] };
  const details = renderToStaticMarkup(<BuyPartDetails line={line} />);
  expect(details).not.toContain('Manufacturer');
  expect(details).not.toContain('buy-details-purchase');
  expect(details).toContain('U1');
});
