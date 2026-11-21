import { useCallback, useEffect, useState } from 'react';
import type { WrittenStep } from '@core/build';

const STEP_TIME_MS = 5_000;
interface Selection { projectId: string; stepId: string }
let lastSelection: Selection | undefined;

export interface AssemblyPlayback {
  index: number;
  playing: boolean;
  seek(index: number): void;
  toggle(): void;
  pause(): void;
}

export function useAssemblyPlayback(projectId: string, steps: readonly WrittenStep[], visible: boolean): AssemblyPlayback {
  const [selection, setSelection] = useState(lastSelection);
  const [playingProject, setPlayingProject] = useState<string>();
  const index = selection?.projectId === projectId ? Math.max(0, steps.findIndex((step) => step.id === selection.stepId)) : 0;
  const nextId = steps[index + 1]?.id;
  const playing = visible && playingProject === projectId && nextId !== undefined;

  const select = useCallback((stepId: string) => {
    lastSelection = { projectId, stepId };
    setSelection(lastSelection);
  }, [projectId]);
  const pause = () => setPlayingProject(undefined);
  const seek = (to: number) => {
    const step = steps[to];
    if (!step) return;
    pause();
    select(step.id);
  };
  const toggle = () => {
    if (playing) return pause();
    if (steps.length < 2) return;
    if (!nextId) select(steps[0].id);
    setPlayingProject(projectId);
  };

  useEffect(() => {
    if (playingProject === undefined) return;
    if (!visible || playingProject !== projectId || !nextId) {
      setPlayingProject(undefined);
      return;
    }
    const timer = window.setTimeout(() => select(nextId), STEP_TIME_MS);
    return () => window.clearTimeout(timer);
  }, [projectId, visible, playingProject, nextId, select]);

  return { index, playing, seek, toggle, pause };
}
