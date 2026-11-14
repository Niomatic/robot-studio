import { dispatch, useApp } from '@/state/store';

/**
 * Adds one instance of a module to the robot and selects it. `assemblyId` says where it
 * goes (null = directly under the robot); left out, it goes into the sub-assembly the
 * person is working in, if any.
 */
export async function addModule(moduleId: string, assemblyId?: string | null): Promise<string | null> {
  const { selectedAssembly, focusAssembly, select } = useApp.getState();
  const into = assemblyId === undefined ? (selectedAssembly ?? focusAssembly) : assemblyId;
  const added = await dispatch<{ id: string }>({ type: 'part.add', moduleId, ...(into ? { assemblyId: into } : {}) });
  if (added) select([added.id]);
  return added?.id ?? null;
}
