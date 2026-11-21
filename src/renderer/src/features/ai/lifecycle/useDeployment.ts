import { useEffect, useRef, useState } from 'react';
import type { DeploymentRequest, DeploymentState, DeploymentTest } from '@core/ai/deployment';
import type { StatusLightSample } from '@core/ai/statusLight';
import { client } from '@/state/api';
import { useApp } from '@/state/store';

type Operation = 'deploy' | 'test' | 'monitor' | 'stop';
type State<T> = { key: string; value: T };

export function useDeployment({ id, destinationId, projectId, projectPath }: DeploymentRequest, readable: boolean, available: boolean) {
  const key = JSON.stringify([projectId, projectPath, id, destinationId]);
  const connected = useApp((store) => store.connected);
  const [snapshot, setSnapshot] = useState<State<DeploymentState> | null>(null);
  const [answer, setAnswer] = useState<State<DeploymentTest> | null>(null);
  const [problem, setProblem] = useState<State<string> | null>(null);
  const [readIssue, setReadIssue] = useState<State<string> | null>(null);
  const [operation, setOperation] = useState<State<Operation> | null>(null);
  const generation = useRef(0);
  const operationRef = useRef<State<Operation> | null>(null);
  const active = useRef<string | null>(null);

  useEffect(() => {
    active.current = key;
    return () => { active.current = null; };
  }, [key]);

  useEffect(() => {
    if (!connected) {
      setSnapshot(null);
      setReadIssue(null);
    }
    if (!readable || !connected) return;
    let disposed = false;
    let timer: number | undefined;
    const refresh = async () => {
      let delay = 3000;
      if (operationRef.current?.key !== key) {
        const ticket = generation.current;
        try {
          const value = await client.call<DeploymentState>('ai.deployment.state', { id, destinationId, projectId, projectPath });
          if (!disposed && ticket === generation.current) {
            setSnapshot({ key, value });
            setReadIssue(null);
          }
          if (value.status === 'serving' || value.status === 'deploying') delay = 1000;
        } catch (error) {
          if (!disposed && ticket === generation.current) setReadIssue({ key, value: (error as Error).message });
        }
      }
      if (!disposed) timer = window.setTimeout(() => void refresh(), delay);
    };
    void refresh();
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [connected, destinationId, id, key, projectId, projectPath, readable]);

  const invoke = async <T extends DeploymentState | DeploymentTest>(
    method: Operation,
    params: { sample?: StatusLightSample; enabled?: boolean } = {},
  ): Promise<T | null> => {
    if (operationRef.current || !connected || !available) return null;
    const running = { key, value: method };
    generation.current += 1;
    operationRef.current = running;
    setOperation(running);
    setProblem(null);
    if (method === 'deploy' || method === 'test' || method === 'stop') setAnswer(null);
    try {
      const result = await client.call<T>(`ai.deployment.${method}`, { id, destinationId, projectId, projectPath, ...params });
      if (active.current !== key) return null;
      setReadIssue(null);
      if ('status' in result) setSnapshot({ key, value: result });
      else setAnswer({ key, value: result });
      return result;
    } catch (error) {
      if (active.current === key) setProblem({ key, value: (error as Error).message });
      return null;
    } finally {
      operationRef.current = null;
      if (active.current === key) setOperation(null);
    }
  };

  const observed = connected && snapshot?.key === key ? snapshot.value : null;
  const issue = readIssue?.key === key ? readIssue.value : null;
  const state = observed && issue ? { ...observed, status: 'unreachable' as const, monitoring: false } : observed;
  const result = state?.status === 'serving' && answer?.key === key &&
    state.release?.sha256 === answer.value.sha256 && state.release.version === answer.value.version ? answer.value : null;

  return {
    state,
    result,
    connected,
    busy: operation?.key === key ? operation.value : null,
    problem: problem?.key === key ? problem.value : issue,
    deploy: () => invoke<DeploymentState>('deploy'),
    test: (sample: StatusLightSample) => invoke<DeploymentTest>('test', { sample }),
    monitor: (enabled: boolean) => invoke<DeploymentState>('monitor', { enabled }),
    stop: () => invoke<DeploymentState>('stop'),
    credentials: () => client.call<{ token: string }>('ai.deployment.credentials', { id, destinationId, projectId, projectPath }),
  };
}

export type Deployment = ReturnType<typeof useDeployment>;
