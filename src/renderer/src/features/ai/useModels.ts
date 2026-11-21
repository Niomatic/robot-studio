import { useCallback, useEffect, useState } from 'react';
import type { PolicyRun } from '@core/ai/policyRun';
import type { RuntimeState, TrialResult, TrialSpec } from '@core/ai/trial';
import type { StatusLightResult, StatusLightSample } from '@core/ai/statusLight';
import type { AiModel, AiTask } from '@core/ai/types';
import type { AiCommand } from '@core/commands/ai';
import { client } from '@/state/api';
import { dispatch, request, useApp } from '@/state/store';

/** What the server says of the models' files: where they are, and which the disk does not have. */
export interface ModelsState {
  folder: string;
  missing: Record<string, string[]>;
}

export interface NewModel {
  /** A path typed by the person; left out, the desktop's dialog chooses. */
  path?: string;
  folder?: boolean;
  /** An existing model the files are added to. */
  id?: string;
  name?: string;
  task?: AiTask;
}

export interface Models {
  models: AiModel[];
  state: ModelsState | null;
  /** Whether this window can open the computer's own file dialog and folders. */
  desktop: boolean;
  /** Brings files of this computer in; answers the id of the model they went to, or null when nothing was added. */
  add(input: NewModel): Promise<string | null>;
  addExample(): Promise<string | null>;
  runExample(id: string, sample: StatusLightSample): Promise<StatusLightResult | { failed: string }>;
  set(id: string, change: Omit<Extract<AiCommand, { type: 'ai.model.set' }>, 'type' | 'id'>): Promise<boolean>;
  remove(model: AiModel, deleteFiles: boolean): Promise<void>;
  reread(id: string): Promise<void>;
  reveal(id: string): void;
  refresh(): void;
  /** What can run a model on this computer; null until the server said. */
  runtimes: RuntimeState[] | null;
  /** The last result of trying a model in this session, and whether its file is still the one that was run. */
  trialOf(id: string): Promise<{ result?: TrialResult; current: boolean; running: boolean } | null>;
  /** Runs the model on this computer; when it could not, why — which the sheet keeps in view. */
  tryIt(id: string, spec: TrialSpec): Promise<TrialResult | { failed: string }>;
  /** The last time a policy was played in the physics in this session. */
  playOf(id: string): Promise<{ result?: PolicyRun; running: boolean } | null>;
  /** Plays a policy on the robot in the physics; when it could not, why. */
  playIt(id: string, spec: { seconds?: number; forward_m_s?: number; left_m_s?: number; turn_rad_s?: number }): Promise<PolicyRun | { failed: string }>;
}

const NONE: AiModel[] = [];

/** The project's AI models as the window works with them (brief 220): the list, what the server knows of their files, and what can be done with one. */
export function useModels(): Models {
  const models = useApp((s) => s.project?.aiModels) ?? NONE;
  const desktop = useApp((s) => !!s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const [state, setState] = useState<ModelsState | null>(null);
  const [runtimes, setRuntimes] = useState<RuntimeState[] | null>(null);
  useEffect(() => void request<{ runtimes: RuntimeState[] }>('ai.runtime').then((answer) => answer && setRuntimes(answer.runtimes)), []);
  const refresh = useCallback(() => void request<ModelsState>('ai.state').then((answer) => answer && setState(answer)), []);

  // What is on disk can change whenever the project's list of models does.
  useEffect(refresh, [refresh, models]);

  return {
    models,
    state,
    desktop,
    refresh,
    add: async (input) => {
      const out = await request<{ id?: string; name?: string; cancelled?: boolean }>('ai.model.add', input);
      if (!out || out.cancelled || !out.id) return null;
      toast('info', input.id ? `Added to ${out.name ?? out.id}.` : `${out.name ?? out.id} is in the project.`);
      return out.id;
    },
    addExample: async () => {
      const out = await request<{ id: string; name: string }>('ai.example.add');
      if (out) toast('info', out.name + ' is in the project.');
      return out?.id ?? null;
    },
    runExample: (id, sample) => client.call<StatusLightResult>('ai.example.run', { id, sample }).catch((error: Error) => ({ failed: error.message })),
    set: async (id, change) => !!(await dispatch({ type: 'ai.model.set', id, ...change })),
    remove: async (model, deleteFiles) => {
      const out = await request<{ folder: string }>('ai.model.remove', { id: model.id, deleteFiles });
      if (out) toast('info', deleteFiles ? `${model.name} and its files were deleted.` : `${model.name} was taken out of the project. Its files are still in ${out.folder} — Undo brings it back.`);
    },
    reread: async (id) => {
      if (await request('ai.model.reread', { id })) toast('info', 'Read again from its files.');
    },
    reveal: (id) => void request('ai.model.reveal', { id }),
    runtimes,
    trialOf: (id) => request('ai.trial', { id }),
    tryIt: (id, spec) => client.call<TrialResult>('ai.trial.run', { id, spec }).catch((e: Error) => ({ failed: e.message })),
    playOf: (id) => request('ai.play', { id }),
    playIt: (id, spec) => client.call<PolicyRun>('ai.play.run', { id, spec }).catch((e: Error) => ({ failed: e.message })),
  };
}
