import { client } from '@/state/api';
import { useApp } from '@/state/store';
import type { VersionWrite } from './model';
import { RemoteDialog } from './RemoteDialog';
import './remote.css';

export interface CloneSource {
  projectId: string;
  filePath: string;
}

export function CloneProjectDialog({ source, close }: { source: CloneSource; close(): void }) {
  const connected = useApp((s) => s.connected);
  const revision = useApp((s) => s.revision);
  const write: VersionWrite = async <T,>(_method: string, args?: Record<string, unknown>, success?: string, onError?: (message: string) => void) => {
    const state = useApp.getState();
    if (state.project?.id !== source.projectId || state.filePath !== source.filePath) return null;
    try {
      const result = await client.call<T>('project.version.clone', { ...args, projectId: source.projectId, revision: state.revision });
      if (success) useApp.getState().toast('info', success);
      return { result };
    } catch (error) {
      onError?.((error as Error).message);
      return null;
    }
  };
  return <RemoteDialog target={{ projectId: source.projectId, revision }} clone busy={!connected} write={write} close={close} />;
}
