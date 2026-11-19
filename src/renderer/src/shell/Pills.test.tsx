import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

const state = { connected: true, diagnostics: { pending: false }, drawer: null, setDrawer: vi.fn() };
const issues = [{ severity: 'error' }, { severity: 'error' }, { severity: 'warning' }];
vi.mock('@/state/store', () => ({ useApp: (pick: (s: typeof state) => unknown) => pick(state), useIssues: () => issues }));
const { HealthPill } = await import('./Pills');

it('says it is reconnecting in the health pill’s own place, so the bar does not grow while the window has lost the studio (brief 39)', () => {
  expect(renderToStaticMarkup(<HealthPill />)).toContain('2 problems');
  state.connected = false;
  const lost = renderToStaticMarkup(<HealthPill />);
  expect(lost).toContain('Reconnecting…');
  expect(lost).not.toContain('problems');
});
