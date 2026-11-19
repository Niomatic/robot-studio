import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { boardPart, staleBoards, storedBoardModule } from '@core/boardModule';
import type { Feature, SolidDerived } from '@core/solid';
import { electricalFixture } from '../kicad/fixture';
import { Jobs } from '../jobs/Jobs';
import { ProjectStore } from '../store';
import { BOARD_SYNC_ORIGIN, BoardRobotService } from './BoardRobot';

/** A kernel that takes its time and counts what it is asked to build. */
function kernel(ms = 20) {
  const built: string[] = [];
  return {
    built,
    async derive(raw: unknown) {
      const features = raw as Feature[], text = JSON.stringify(features);
      built.push(text);
      await new Promise((done) => setTimeout(done, ms));
      const derived: SolidDerived = { hash: `h${text.length}-${built.length}`, bounds: { min: [0, 0, 0], max: [1, 1, 1] }, volume_mm3: 1000, centerOfMass: [0, 0, 0], triangles: 12 };
      return { features, derived };
    },
  };
}

function bench(editing: { pcb: boolean }) {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-board-in-robot-')));
  store.project = electricalFixture();
  const solids = kernel(), jobs = new Jobs();
  const robot = new BoardRobotService(store, solids, jobs, () => editing.pcb);
  /** Longer than the pause the service waits for an edit to settle: what has not started by then does not start. */
  const idle = () => new Promise((done) => setTimeout(done, 900));
  /** Until the board is as its PCB is and nothing is at work, at most a few seconds. */
  const settled = async () => { for (let i = 0; i < 160 && (jobs.list.length || staleBoards(store.project, store.lookup).length); i++) await new Promise((done) => setTimeout(done, 25)); };
  return { store, solids, jobs, robot, idle, settled };
}

it('leaves the board in the robot alone while its PCB is worked on, and brings it up once the PCB place is left (brief 181)', async () => {
  const editing = { pcb: false }, { store, solids, robot, idle, settled } = bench(editing);
  const placed = await robot.place({ position: [0, 0, 50] }, 'test');
  const board = boardPart(store.project, 'PCB1')!;
  expect(placed.partId).toBe(board.id);
  expect(storedBoardModule(store.project, 'PCB1')!.solid!.derived).toBeDefined();
  expect(staleBoards(store.project, store.lookup)).toEqual([]);
  const id = Object.keys(store.project.pcb.placements)[0], at = store.project.pcb.placements[id];
  const where = () => store.project.parts.find((part) => part.id === id)!.position;
  const seated = where(), hash = () => storedBoardModule(store.project, 'PCB1')!.solid!.derived!.hash, first = hash();

  // In the PCB place: the part is moved again and again, the outline changed — nothing is built, nothing moves in 3D.
  editing.pcb = true;
  const asked = solids.built.length;
  for (let step = 1; step <= 5; step++) store.dispatch({ type: 'pcb.place', partId: id, x: at.x + step, y: at.y, rotation: at.rotation, side: at.side }, 'ui');
  store.dispatch({ type: 'pcb.outline.set', outline: { corner: 3 } }, 'ui');
  await idle();
  expect(solids.built.length).toBe(asked);
  expect(where()).toEqual(seated);
  expect(staleBoards(store.project, store.lookup)).toEqual(['PCB1']);

  // The person goes to the robot: one build, for the PCB as it is now, and the part stands where the PCB has it.
  const undoable = store.state.canUndo, revBefore = store.rev;
  const origins: string[] = [];
  store.on('project', (origin: string) => origins.push(origin));
  editing.pcb = false;
  store.setUi({ workspace: 'assembly' }, 'ui');
  await settled();
  expect(solids.built.length).toBe(asked + 1);
  expect(where()).toEqual([seated[0] + 5, seated[1], seated[2]]);
  expect(hash()).not.toBe(first);
  expect(staleBoards(store.project, store.lookup)).toEqual([]);
  expect(origins).toEqual([BOARD_SYNC_ORIGIN]);
  expect(store.rev).toBe(revBefore + 1);
  expect(store.state.canUndo).toBe(undoable);

  // It was no Undo step of its own: Undo takes the outline back, and the board follows that PCB again.
  store.undo('ui');
  expect(store.project.pcb.outline?.corner).toBeUndefined();
  await settled();
  expect(staleBoards(store.project, store.lookup)).toEqual([]);
  expect(where()).toEqual([seated[0] + 5, seated[1], seated[2]]);
});

it('builds at once when it is asked to, also in the PCB place: Save', async () => {
  const editing = { pcb: true }, { store, robot, idle } = bench(editing);
  await robot.place({}, 'test');
  store.dispatch({ type: 'pcb.outline.set', outline: { corner: 2 } }, 'ui');
  await idle();
  expect(staleBoards(store.project, store.lookup)).toEqual(['PCB1']);
  expect((await robot.sync()).boards).toEqual(['PCB1']);
  expect(staleBoards(store.project, store.lookup)).toEqual([]);
  expect((await robot.sync()).boards).toEqual([]);
});

it('drops what was built for a PCB that changed meanwhile and builds for the one that is there', async () => {
  const editing = { pcb: false }, { store, solids, robot, settled } = bench(editing);
  await robot.place({}, 'test');
  editing.pcb = true;
  store.dispatch({ type: 'pcb.outline.set', outline: { corner: 2 } }, 'ui');
  const running = robot.sync();
  // The kernel is at work on corner 2 when the outline changes again.
  await new Promise((done) => setTimeout(done, 5));
  store.dispatch({ type: 'pcb.outline.set', outline: { corner: 4 } }, 'ui');
  await running;
  await settled();
  expect(storedBoardModule(store.project, 'PCB1')!.solid!.features[0]).toMatchObject({ sketch: { radius: 4 } });
  expect(staleBoards(store.project, store.lookup)).toEqual([]);
  expect(solids.built.length).toBeGreaterThanOrEqual(3);
});
