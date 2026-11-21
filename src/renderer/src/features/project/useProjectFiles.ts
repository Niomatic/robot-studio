import { useEffect, useState } from 'react';
import type { PackageListing } from '@core/package';
import { client } from '@/state/api';
import { useApp } from '@/state/store';

type FileListResult = { scope: string } & ({ listing: PackageListing; error?: never } | { listing?: never; error: string });

/** The project as its package — every file the server would save now. Asked again a moment after the project changes. */
export function useProjectFiles(active = true) {
  const project = useApp((s) => s.project);
  const filePath = useApp((s) => s.filePath);
  const connected = useApp((s) => s.connected);
  const [result, setResult] = useState<FileListResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const scope = JSON.stringify([project?.id, filePath]);
  const current = result?.scope === scope ? result : null;
  const first = !current?.listing;

  useEffect(() => {
    if (!project || !connected || !active) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      client.call<PackageListing>('project.files').then(
        (listing) => !stale && setResult({ scope, listing }),
        (error: Error) => !stale && setResult({ scope, error: error.message || 'The server could not list the project files.' }),
      );
    }, first ? 0 : 250);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
    // A successful listing changes the debounce for the next request, but does not start one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, scope, connected, active, attempt]);

  return {
    listing: current?.listing,
    error: current?.error ?? (!connected && first ? 'The connection to Robot Studio is unavailable.' : undefined),
    retry: () => {
      setResult(null);
      setAttempt((n) => n + 1);
    },
    connected,
  };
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
