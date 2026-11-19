import { SETTING_DEFAULTS, settingDef, type SettingKey, type Settings, type SettingValue, type SettingValues } from '@core/settings';
import { dispatch, request, useApp } from './store';

/** A setting as it is in effect here: the open project's own where it may set one, else the person's, else the default. */
function inEffect<K extends SettingKey>(key: K, person: SettingValues, project: SettingValues | undefined): Settings[K] {
  const own = settingDef(key)?.project ? project?.[key] : undefined;
  return (own ?? person[key] ?? SETTING_DEFAULTS[key]) as Settings[K];
}

/** One setting, kept current: the component draws again when it changes, and only then (brief 177). */
export function useSetting<K extends SettingKey>(key: K): Settings[K] {
  return useApp((s) => inEffect(key, s.settings, s.project?.preferences));
}

/** One setting as it is now, outside a component (a gesture, a handler). */
export function settingNow<K extends SettingKey>(key: K): Settings[K] {
  const s = useApp.getState();
  return inEffect(key, s.settings, s.project?.preferences);
}

/** The person's own settings, for every project; null puts one back to its default. */
export const setPersonSettings = (values: Record<string, SettingValue | null>) => request('settings.set', { values });

/** What the open project sets for itself (one Undo step); null lets it follow the person's again. */
export const setProjectSettings = (values: Record<string, SettingValue | null>) => dispatch({ type: 'settings.project', values });

/** What a new board starts with, from the settings in effect: its units and how its regions are rebuilt (brief 177). */
export function newBoardSettings(): { units: Settings['pcb.units']; regionRebuild?: 'auto' } {
  return { units: settingNow('pcb.units'), ...(settingNow('pcb.regions') === 'auto' ? { regionRebuild: 'auto' as const } : {}) };
}
