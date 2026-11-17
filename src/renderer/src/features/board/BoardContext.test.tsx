import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { electricalFixture, fixtureLookup } from '../../../../server/kicad/fixture';
import { BoardContext } from './BoardContext';

vi.mock('@/state/store', () => ({ dispatch: vi.fn(), useApp: { getState: vi.fn() } }));
vi.mock('@/state/api', () => ({ client: { call: vi.fn() } }));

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

it('edits a selected track’s width and a via’s size in Properties (brief 152)', () => {
  const project = electricalFixture(), trace = project.pcb.traces[0];
  project.pcb.vias.push({ id: 'VI1', netId: trace.netId, at: [30, 20], drill: .4, diameter: .8 });
  const props = { project, boardId: 'PCB1', lookup: fixtureLookup(project), partId: null, close() {}, setup() {}, schematic() {}, robot() {}, remove() {} };
  const track = renderToStaticMarkup(<BoardContext {...props} copperId={trace.id} />);
  expect(track).toContain('Width · mm');
  expect(track).toMatch(/<input[^>]*value="0.25"/);
  expect(track).toMatch(/<button[^>]*disabled[^>]*>Apply width/);
  const via = renderToStaticMarkup(<BoardContext {...props} copperId="VI1" />);
  expect(via).toContain('Diameter · mm'); expect(via).toContain('Drill · mm');
  expect(via).toMatch(/<button[^>]*disabled[^>]*>Apply size/);
});
