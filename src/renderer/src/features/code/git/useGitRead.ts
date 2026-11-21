import { useEffect, useState } from 'react';
import { client } from '@/state/api';

type Read<T> = { data: T; error?: never } | { data?: never; error: string };

/** Ignore replies for a revision, selection or repository the panel has left. */
export function useGitRead<T>(method: string, args: object | null, refresh: number, delay = 0): Partial<Read<T>> {
  const request = args && JSON.stringify(args);
  const key = JSON.stringify([method, request, refresh]);
  const [settled, setSettled] = useState<{ key: string; result: Read<T> }>();

  useEffect(() => {
    if (request === null) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void client.call<T>(`project.version.${method}`, JSON.parse(request)).then(
        (data) => { if (current) setSettled({ key, result: { data } }); },
        (error: Error) => { if (current) setSettled({ key, result: { error: error.message } }); },
      );
    }, delay);
    return () => { current = false; window.clearTimeout(timer); };
  }, [method, request, key, delay]);

  return settled?.key === key ? settled.result : {};
}
