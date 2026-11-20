import { useCallback, useEffect, useState } from 'react';
import type { LearningTask, TaskFreshness } from '@core/ai/tasks';
import { client } from '@/state/api';
import { request, useApp } from '@/state/store';

/** How a task stands, as the server tells it: against the design, and its files changed since they were written. */
export interface TaskStanding {
  id: string;
  fresh: TaskFreshness;
  edited: string[];
  missing: string[];
}

export interface Tasks {
  tasks: LearningTask[];
  standing: Map<string, TaskStanding>;
  generate(input: { trainer: string; kind: string; name: string; options: Record<string, string | number> }): Promise<{ id: string } | { failed: string }>;
  regenerate(id: string, force: boolean): Promise<void>;
  read(id: string, path: string): Promise<string | null>;
  remove(id: string, deleteFiles: boolean): Promise<void>;
  reveal(id: string): void;
}

const NONE: LearningTask[] = [];

/** The project's learning tasks as the window works with them (package AI5): the records with the project, how each stands asked of the server. */
export function useTasks(): Tasks {
  const tasks = useApp((s) => s.project?.aiTasks) ?? NONE;
  const parts = useApp((s) => s.project?.parts);
  const mates = useApp((s) => s.project?.mates);
  const toast = useApp((s) => s.toast);
  const [standing, setStanding] = useState(new Map<string, TaskStanding>());
  const refresh = useCallback(() => void request<{ tasks: TaskStanding[] }>('ai.tasks').then((answer) => answer && setStanding(new Map(answer.tasks.map((t) => [t.id, t])))), []);
  // Asked again when the tasks, or what of the design they are written from, changed.
  useEffect(refresh, [refresh, tasks, parts, mates]);
  return {
    tasks,
    standing,
    generate: (input) => client.call<{ id: string }>('ai.task.generate', input).catch((e: Error) => ({ failed: e.message })),
    regenerate: async (id, force) => {
      const out = await request<{ kept?: string }>('ai.task.regenerate', { id, force });
      if (out) toast('info', out.kept ?? 'The task was written again from the robot as it is now.');
      refresh();
    },
    read: async (id, path) => {
      const out = await request<{ text: string }>('ai.task.file', { id, path });
      // An agent may have edited it since: the marks are asked again with the text.
      refresh();
      return out?.text ?? null;
    },
    remove: async (id, deleteFiles) => {
      const out = await request<{ folder: string }>('ai.task.remove', { id, deleteFiles });
      if (out) toast('info', deleteFiles ? 'The task and its folder were deleted.' : `The task was taken out of the project. ${out.folder}.`);
    },
    reveal: (id) => void request('ai.task.reveal', { id }),
  };
}
