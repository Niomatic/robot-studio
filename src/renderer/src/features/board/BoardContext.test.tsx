import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { electricalFixture, fixtureLookup } from '../../../../server/kicad/fixture';
import { BoardContext } from './BoardContext';

vi.mock('@/state/store', () => ({ dispatch: vi.fn(), useApp: { getState: vi.fn() } }));

it('shows compact lock/unlock controls and disables pose editing and unplace for locked components', () => {
  const project = electricalFixture(), partId = project.parts[0].id;
  const props = { project, boardId: 'PCB1', lookup: fixtureLookup(project), partId, copperId: null, close() {}, setup() {}, schematic() {}, robot() {}, remove() {} };
  const unlocked = renderToStaticMarkup(<BoardContext {...props} />);
  expect(unlocked).toContain('Lock position');
  expect(unlocked).toContain('aria-pressed="false"');
  expect(unlocked.match(/<input[^>]*disabled/g)).toBeNull();
  project.pcb.placements[partId].locked = true;
  const locked = renderToStaticMarkup(<BoardContext {...props} />);
  expect(locked).toContain('Unlock position');
  expect(locked).toContain('aria-pressed="true"');
  expect(locked.match(/<input[^>]*disabled/g)).toHaveLength(3);
  expect(locked).toMatch(/<select[^>]*disabled/);
  expect(locked).toMatch(/<button[^>]*disabled[^>]*>Apply placement/);
  expect(locked).toMatch(/<button[^>]*disabled[^>]*title="Unlock position before unplacing"/);
});
