import { expect, it } from 'vitest';
import { applyCommand } from '@core/commands';
import { buildMjcf } from '@core/mjcf';
import { buildLegRobot } from '@core/testing/legRobot';
import { simulateStand } from './SimEngine';

it('holds a fixed base where it is built: stood on one edge it neither drops nor tips', async () => {
  const { project, lookup, ids } = buildLegRobot();
  // The slab turned 45° rests on one edge: free, it topples; fastened, it stays as built.
  let tilted = applyCommand(project, { type: 'part.update', id: ids.slab, patch: { rotation: [45, 0, 0] } }, lookup).project;
  const free = await simulateStand(buildMjcf(tilted, lookup));
  expect(free.fell).toBe(true);
  tilted = applyCommand(tilted, { type: 'project.meta', fixedBase: true }, lookup).project;
  const fixed = await simulateStand(buildMjcf(tilted, lookup));
  expect(fixed).toMatchObject({ fell: false, dropped_mm: 0, tilt_deg: 0 });
  expect(fixed.notes).toContain('The robot is fastened to the world: its base is held where it is built.');
});
