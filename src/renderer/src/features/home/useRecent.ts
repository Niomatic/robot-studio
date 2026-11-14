import { useCallback, useEffect, useState } from 'react';
import type { RecentProject } from '@core/protocol';
import { request, useApp } from '@/state/store';

/** The projects opened lately, as the server keeps them; asked again whenever another project is opened or renamed. */
export function useRecent(): { list: RecentProject[] | null; refresh: () => void } {
  const filePath = useApp((s) => s.filePath);
  const name = useApp((s) => s.project?.name);
  const [list, setList] = useState<RecentProject[] | null>(null);
  const refresh = useCallback(() => {
    void request<RecentProject[]>('recent.list').then((r) => r && setList(r));
  }, []);
  useEffect(() => refresh(), [refresh, filePath, name]);
  return { list, refresh };
}
