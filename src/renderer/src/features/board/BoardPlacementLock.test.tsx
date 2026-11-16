import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { emptyBoardLayout } from '@core/boards';
import { electricalFixture } from '../../../../server/kicad/fixture';
import { BoardPlacementLock } from './BoardPlacementLock';

vi.mock('@/state/store', () => ({ dispatch: vi.fn() }));

it('shows a closed lock only when every component on the selected board is locked', () => {
  const project = electricalFixture();
  const render = () => renderToStaticMarkup(<BoardPlacementLock project={project} boardId="PCB1" disabled={false} />);
  expect(render()).toContain('aria-label="Lock all component positions" aria-pressed="false"');
  Object.values(project.pcb.placements)[0].locked = true;
  expect(render()).toContain('aria-pressed="false"');
  for (const placement of Object.values(project.pcb.placements)) placement.locked = true;
  expect(render()).toContain('aria-label="Unlock all component positions" aria-pressed="true"');
  expect(render()).toContain('icon-btn on');
  const auxiliary = emptyBoardLayout();
  project.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Auxiliary', pcb: auxiliary }];
  const empty = renderToStaticMarkup(<BoardPlacementLock project={project} boardId="PCB2" disabled={false} />);
  expect(empty).toContain('aria-pressed="false" disabled=""');
});

it('disables the lock while a placement, route or region edit is active', () => {
  const markup = renderToStaticMarkup(<BoardPlacementLock project={electricalFixture()} boardId="PCB1" disabled />);
  expect(markup).toContain('disabled=""');
});
