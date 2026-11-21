import type { RobotPartsAction } from '@core/protocol';
import { showsPlace, viewKey } from '@core/windows';
import { client } from '@/state/api';
import { openPopup } from '@/state/popups';
import { request, useApp } from '@/state/store';

function askRobot(action: RobotPartsAction): void {
  const { info, windows } = useApp.getState();
  if (!info?.desktop && !client.view && !showsPlace(null, windows, 'assembly')) openPopup(viewKey({ place: 'assembly' }));
  void request('window.show', { workspace: 'assembly', robot: action });
}

export function placePartInRobot(moduleId: string): void {
  const { filePath, focusAssembly } = useApp.getState();
  askRobot({ kind: 'place', filePath, moduleId, assemblyId: focusAssembly ?? undefined });
}

export function cancelPartPlacement(): boolean {
  if (useApp.getState().robotFromParts?.kind !== 'place') return false;
  useApp.setState({ robotFromParts: null });
  return true;
}

export function showPartsInRobot(ids: readonly string[]): void {
  if (ids.length) askRobot({ kind: 'show', filePath: useApp.getState().filePath, ids: [...new Set(ids)] });
}
