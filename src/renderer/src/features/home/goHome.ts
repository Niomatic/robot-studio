import { request, useApp } from '@/state/store';
import { takeSnapshot } from './snapshot';

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Leaves the place for the Home page, keeping a picture of the robot as it was left (brief 102). */
export async function goHome(): Promise<void> {
  const s = useApp.getState();
  if (s.home) return;
  // The picture shows the robot, not what happened to be selected on it.
  if (s.selection.length || s.selectedAssembly) {
    s.select([]);
    s.selectAssembly(null);
    await nextFrame();
    await nextFrame();
  }
  const image = takeSnapshot();
  if (image) await request('recent.thumbnail', { image });
  useApp.getState().setHome(true);
}

/** From the Home page into the project that is open now: the robot first. */
export const enterProject = () => useApp.getState().setWorkspace('assembly');
