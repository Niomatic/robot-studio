export const PYTHON_ENVIRONMENT_SETTING = 'code.environment';

/** A portable reference to an environment registered on this computer. */
export function isPythonEnvironmentId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
}

export interface PythonEnvironment {
  id: string;
  name: string;
  kind: 'managed' | 'existing';
  interpreter: string;
  available: boolean;
  version?: string;
}

export interface PythonEnvironmentState {
  environments: PythonEnvironment[];
}
