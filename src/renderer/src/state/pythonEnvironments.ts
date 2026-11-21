import { useEffect, useState } from 'react';
import { PYTHON_ENVIRONMENT_SETTING, type PythonEnvironment, type PythonEnvironmentState } from '@core/pythonEnvironment';
import type { PythonInterpreterInfo } from '@core/protocol';
import { dispatch, request, useApp } from './store';

export type SystemInterpreters = { list: PythonInterpreterInfo[]; chosen: PythonInterpreterInfo | null };

export function usePythonEnvironments(active = true) {
  const state = useApp((s) => s.pythonEnvironments);
  const connected = useApp((s) => s.connected);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active || !connected) return;
    setFailed(false);
    const before = useApp.getState().pythonEnvironments;
    let current = true;
    void request<PythonEnvironmentState>('python.environments').then((answer) => {
      if (!current) return;
      if (!answer) setFailed(true);
      else if (useApp.getState().pythonEnvironments === before) useApp.setState({ pythonEnvironments: answer });
    });
    return () => { current = false; };
  }, [active, connected]);
  return { state, failed };
}

export const useProjectEnvironmentId = () => useApp((s) => s.project?.preferences?.[PYTHON_ENVIRONMENT_SETTING] || '');

export function selectProjectEnvironment(id: string, filePath: string) {
  if (useApp.getState().filePath === filePath) return dispatch({ type: 'settings.project', values: { [PYTHON_ENVIRONMENT_SETTING]: id || null } });
}

export const pythonEnvironmentDetail = (environment: PythonEnvironment) =>
  [environment.kind === 'managed' ? 'Managed' : 'Existing interpreter', environment.version && `Python ${environment.version}`].filter(Boolean).join(' · ');
