import type { RunState } from '@core/protocol';

/** How the Run console's job stands, in a few words — for the Code place's Run window and for Build's apps. */
export function runStatus(run: RunState | null): { text: string; tone: 'run' | 'ok' | 'err' | 'idle' } {
  if (!run?.kind) return { text: 'Nothing has run yet', tone: 'idle' };
  if (run.running) return { text: run.kind === 'deploy' ? 'Copying…' : 'Running…', tone: 'run' };
  if (run.error) return { text: 'Could not start', tone: 'err' };
  if (run.exitCode === 0) return { text: run.kind === 'deploy' ? 'Deployed' : 'Finished', tone: 'ok' };
  return { text: run.exitCode === null ? 'Stopped' : `Exit code ${run.exitCode}`, tone: 'err' };
}
