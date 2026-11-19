import { checkSettingsPatch, patchSettings } from '../settings';
import type { Project } from '../types';

/** What this project sets for itself over the person's settings (brief 180): one Undo step. */
export type SettingsCommand = {
  type: 'settings.project';
  /** Setting → value; null lets the project follow the person's setting again. Settings left out stay as they are. */
  values: Record<string, unknown>;
};

export function applySettingsCommand(p: Project, cmd: SettingsCommand): Record<string, unknown> {
  const patch = checkSettingsPatch(cmd.values, true);
  const next = patchSettings(p.preferences, patch);
  if (next) p.preferences = next;
  else delete p.preferences;
  return { project: next ?? {}, changed: Object.keys(patch) };
}
