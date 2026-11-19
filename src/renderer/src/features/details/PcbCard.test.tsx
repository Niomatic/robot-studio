import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { electricalFixture } from '../../../../server/kicad/fixture';

const state = { project: electricalFixture(), select: vi.fn(), openPcb: vi.fn(), setWorkspace: vi.fn() };
vi.mock('@/state/store', () => ({ dispatch: vi.fn(), useApp: (pick: (s: typeof state) => unknown) => pick(state) }));
const { PcbCard } = await import('./PcbCard');

it('offers a part on its board the PCB, or a place on it, and a part on no board the robot in 3D, first on the schematic (brief 182)', () => {
  const project = state.project;
  const part = project.parts.find((item) => project.pcb.placements[item.id])!;
  const def = { id: part.moduleId, name: 'x', category: 'controller', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'io' }] } as never;
  part.boardId = 'PCB1';
  expect(renderToStaticMarkup(<PcbCard part={part} def={def} />)).toContain('See it on the PCB');
  delete project.pcb.placements[part.id];
  expect(renderToStaticMarkup(<PcbCard part={part} def={def} />)).toContain('Add it to the PCB');
  // A part on no board — an actuator, a battery — is the robot's: its way is the 3D design.
  delete part.boardId;
  const free = renderToStaticMarkup(<PcbCard part={part} def={def} />);
  expect(free).toContain('See it in the robot');
  expect(free).toContain('on no board');
  // A part with no pins has no footprint: nothing to offer.
  expect(renderToStaticMarkup(<PcbCard part={part} def={{ ...(def as object), pins: [] } as never} />)).toBe('');
});
