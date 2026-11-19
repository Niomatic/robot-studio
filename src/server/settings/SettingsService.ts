import { EventEmitter } from 'node:events';
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { checkSettingsPatch, normalizeSettings, patchSettings, resolveSettings, type SettingValues, type Settings } from '@core/settings';

/** The file of the person's settings in the data folder. */
const FILE = 'settings.json';
const FORMAT = 1;

/**
 * The person's own settings, for every project (brief 180), kept in `settings.json` of the data folder. A project's own
 * settings are part of the project (`Project.preferences`); this service holds what is under them.
 *
 * shortcut: one file on this computer. When people sign in, the settings of scope "user" go to their account and come
 * back from it; those of scope "machine" (a folder on this disk) stay here. Swap the file for that store here alone.
 */
export class SettingsService extends EventEmitter {
  private file: string;
  private stored: SettingValues | undefined;

  constructor(dataDir: string) {
    super();
    this.file = join(dataDir, FILE);
    this.stored = this.read();
  }

  /** The person's settings as set — what is not set follows the default. */
  get values(): SettingValues {
    return this.stored ?? {};
  }

  /** Every setting in effect for this project: the default, the person's own, then the project's. */
  inEffect(project?: SettingValues): Settings {
    return resolveSettings(this.stored, project);
  }

  /** Sets some of the person's settings (null puts one back to its default). Nothing changes when one value is wrong. */
  set(patch: unknown): SettingValues {
    const checked = checkSettingsPatch(patch, false);
    const folder = checked['build.folder'];
    if (typeof folder === 'string' && folder !== '' && (!isAbsolute(folder) || !existsSync(folder) || !statSync(folder).isDirectory())) throw new Error(`"${folder}" is not an existing folder on this computer.`);
    this.stored = patchSettings(this.stored, checked);
    this.write();
    this.emit('change', this.values);
    return this.values;
  }

  private read(): SettingValues | undefined {
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as { values?: unknown };
      return normalizeSettings(raw?.values);
    } catch {
      // No file yet, or one that cannot be read: every setting follows its default. The file is written again on the next change.
      return undefined;
    }
  }

  private write(): void {
    writeFileSync(`${this.file}.tmp`, JSON.stringify({ format: FORMAT, values: this.values }, null, 2), 'utf8');
    renameSync(`${this.file}.tmp`, this.file);
  }
}
