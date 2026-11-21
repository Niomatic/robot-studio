import type { RunState, ExtensionsState } from '@core/protocol';
import type { Extension, ExtensionAction } from '@core/types';

function runsCode(action: ExtensionAction, run: RunState) {
  return action.kind === 'code' && run.kind === 'run' && run.partId === action.partId && run.path === action.path;
}

export function runningTool(extension: Extension, run: RunState | null): boolean {
  return !!run?.running && ((run.kind === 'tool' && run.extension === extension.id) || extension.actions.some((action) => runsCode(action, run)));
}

export function toolActionState(id: string, action: ExtensionAction, run: RunState | null, state: ExtensionsState | null) {
  const running = !!run?.running && ((run.kind === 'tool' && run.extension === id && run.action === action.id) || runsCode(action, run));
  const missing = action.kind !== 'code' && !!state?.items[id]?.missing.includes(action.file);
  let blocked: string | undefined;
  if (missing) blocked = `${action.file} is missing.`;
  else if (action.kind === 'open' && state?.canOpen === false) blocked = 'Open this file in the desktop app.';
  else if (action.kind !== 'open' && run?.running) blocked = running ? 'This action is running.' : 'Stop the current program to continue.';
  return { running, missing, blocked };
}
