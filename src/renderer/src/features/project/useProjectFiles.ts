import { useEffect, useState } from 'react';
import type { PackageListing } from '@core/package';
import { client } from '@/state/api';
import { useApp } from '@/state/store';

/** The project as its package — every file the server would save now. Asked again a moment after the project changes. */
export function useProjectFiles(active = true): PackageListing | null {
  const project = useApp((s) => s.project);
  const connected = useApp((s) => s.connected);
  const [listing, setListing] = useState<PackageListing | null>(null);
  const first = listing === null;
  useEffect(() => {
    if (!connected || !active) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      client.call<PackageListing>('project.files').then(
        (next) => !stale && setListing(next),
        () => undefined,
      );
    }, first ? 0 : 250);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, connected, active]);
  return listing;
}

/** The text of one file of the package; null while it loads and for a file that is not text. `when` changes when it should be read again. */
export function useFileText(path: string | null, when: unknown): string | null {
  const [loaded, setLoaded] = useState<{ path: string; text: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let stale = false;
    client.call<{ path: string; text: string | null }>('project.file', { path }).then(
      (file) => !stale && setLoaded(file),
      () => !stale && setLoaded({ path, text: null }),
    );
    return () => {
      stale = true;
    };
  }, [path, when]);
  return loaded?.path === path ? loaded.text : null;
}
