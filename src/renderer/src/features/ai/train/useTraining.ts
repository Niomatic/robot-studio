import { useCallback, useEffect, useState } from 'react';
import type { LiveRun, Recipe, TrainerSpec, TrainingRun } from '@core/ai/training';
import { client } from '@/state/api';
import { request, useApp } from '@/state/store';

/** A trainer as the server tells of it: what it is, and whether this computer can train with it now. */
export interface TrainerState extends TrainerSpec {
  ready: boolean;
  version?: string;
  problem?: string;
}

/** One run as the server tells of it: its record with how far it is, and the end of its log. */
export interface RunView {
  run: TrainingRun;
  live: boolean;
  doing?: string;
  log: string[];
}

export interface Training {
  runs: TrainingRun[];
  running: LiveRun[];
  /** The trainers in effect, asked of the server; null until it said. */
  trainers: TrainerState[] | null;
  refreshTrainers(): void;
  start(input: { name: string; trainer: string; recipe: Recipe }): Promise<TrainingRun | { failed: string }>;
  stop(id: string): Promise<void>;
  remove(id: string, deleteFiles: boolean): Promise<void>;
}

const NONE: TrainingRun[] = [];

/** The project's training runs as the window works with them (package AI4). */
export function useTraining(): Training {
  const runs = useApp((s) => s.project?.aiRuns) ?? NONE;
  const running = useApp((s) => s.training);
  const addons = useApp((s) => s.addons);
  const toast = useApp((s) => s.toast);
  const [trainers, setTrainers] = useState<TrainerState[] | null>(null);
  const refreshTrainers = useCallback(() => void request<{ trainers: TrainerState[] }>('ai.trainers').then((answer) => answer && setTrainers(answer.trainers)), []);
  // An add-on that brings a trainer may have come or gone.
  useEffect(refreshTrainers, [refreshTrainers, addons]);
  return {
    runs,
    running,
    trainers,
    refreshTrainers,
    start: (input) => client.call<TrainingRun>('ai.train.start', input).catch((e: Error) => ({ failed: e.message })),
    stop: async (id) => {
      if (await request('ai.train.stop', { id })) toast('info', 'Stopping the run and everything it started.');
    },
    remove: async (id, deleteFiles) => {
      const out = await request<{ folder: string }>('ai.train.remove', { id, deleteFiles });
      if (out) toast('info', deleteFiles ? 'The run and its folder were deleted.' : `The run was taken out of the project. ${out.folder}.`);
    },
  };
}

/** One run's view, asked again while it runs (the live push carries its curves; the log tail is asked for). */
export function useRunView(id: string, live: boolean): RunView | null {
  const [view, setView] = useState<RunView | null>(null);
  const runs = useApp((s) => s.project?.aiRuns);
  useEffect(() => {
    let gone = false;
    const ask = () => void client.call<RunView>('ai.train.of', { id, lines: 60 }).then((answer) => !gone && setView(answer)).catch(() => undefined);
    ask();
    const timer = live ? setInterval(ask, 1500) : null;
    return () => {
      gone = true;
      if (timer) clearInterval(timer);
    };
  }, [id, live, runs]);
  return view && view.run.id === id ? view : null;
}
