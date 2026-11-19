import { useEffect, useState } from 'react';
import { client } from '@/state/api';

/** Asks the server, and forgets the answer when what it was asked for has changed meanwhile. */
export function useAnswer<T>(method: string, params: Record<string, unknown> | null, delay = 0): { answer: T | null; problem: string; waiting: boolean } {
  const [state, setState] = useState<{ answer: T | null; problem: string; waiting: boolean }>({ answer: null, problem: '', waiting: false });
  const key = params && JSON.stringify(params);
  useEffect(() => {
    if (!key) { setState({ answer: null, problem: '', waiting: false }); return; }
    let live = true;
    setState({ answer: null, problem: '', waiting: true });
    const timer = window.setTimeout(() => {
      client.call<T>(method, JSON.parse(key))
        .then((answer) => live && setState({ answer, problem: '', waiting: false }))
        .catch((error: Error) => live && setState({ answer: null, problem: error.message, waiting: false }));
    }, delay);
    return () => { live = false; window.clearTimeout(timer); };
  }, [method, key, delay]);
  return state;
}
