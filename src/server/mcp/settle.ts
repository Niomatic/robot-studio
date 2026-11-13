const WAIT_MS = 45_000;

/**
 * MCP clients give up on a call after about a minute, but installs, first builds, big
 * STEP imports and waiting for the user's approval can take longer. Long work therefore
 * answers early with "pending" and keeps running; the caller checks back with `checkWith`.
 */
export async function settleWithin<T>(work: Promise<T>, what: string, checkWith: string): Promise<T | { pending: true; note: string }> {
  work.catch(() => undefined); // a failure after we answered is found by checking back, not raised as an unhandled rejection
  let timer: NodeJS.Timeout | undefined;
  const early = new Promise<{ pending: true; note: string }>((resolve) => {
    timer = setTimeout(() => resolve({ pending: true, note: `${what} is still in progress. Call ${checkWith} to see when it finishes and how it ended.` }), WAIT_MS);
  });
  try {
    return await Promise.race([work, early]);
  } finally {
    clearTimeout(timer);
  }
}
