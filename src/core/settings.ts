import { isPythonEnvironmentId, PYTHON_ENVIRONMENT_SETTING } from './pythonEnvironment';

/**
 * The settings of the studio (brief 180): what a person sets once and every project then follows — how wide the snap
 * steps of the robot are, which pins a schematic opens with, the units of a new board, the editor's font — and what a
 * project may set for itself, over them. One table: the window, the server and agents all read it.
 *
 * Where a value comes from, last wins: the default here → the person's own (all projects) → the open project's.
 * Only settings marked `project` can be set for one project: they are conventions of a design. The rest are the
 * person's (how they like to work) or this computer's (a folder on its disk), never a project's.
 */

/** A setting that follows the person — to another computer once they sign in — or belongs to this computer alone. */
export type SettingScope = 'user' | 'machine';
export type SettingValue = string | number | boolean;

/** The pages of the Settings place with settings of this table, in the order of the top bar. */
export const SETTING_SECTIONS = ['general', 'robot', 'schematic', 'pcb', 'code', 'build'] as const;
export type SettingSection = (typeof SETTING_SECTIONS)[number];

/** Every setting and its default: the type of each value is the type of its default. */
export const SETTING_DEFAULTS = {
  'general.start': 'project' as 'project' | 'home',
  'general.wheelZoom': 'in' as 'in' | 'out',
  'general.dictation': 'auto' as 'auto' | 'en-US' | 'fa-IR' | 'de-DE' | 'ar-SA',
  'robot.snapMove': 1,
  'robot.snapTurn': 15,
  'robot.snapJoint': 5,
  'robot.physics': true,
  'schematic.pins': 'all' as 'all' | 'connected',
  'schematic.wireCorners': 'square' as 'square' | 'diagonal',
  'pcb.units': 'mm' as 'mm' | 'mil' | 'in',
  'pcb.regions': 'manual' as 'manual' | 'auto',
  'pcb.netNames': 'readable' as 'off' | 'early' | 'readable' | 'late',
  'code.fontSize': 13,
  'code.wordWrap': false,
  'code.minimap': false,
  'code.parameterHints': true,
  [PYTHON_ENVIRONMENT_SETTING]: '',
  'build.folder': '',
};

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type Settings = { -readonly [K in SettingKey]: (typeof SETTING_DEFAULTS)[K] };
/** Values set somewhere — the person's, or a project's — by key; a key left out is not set there. */
export type SettingValues = Partial<Settings>;

interface Base<K extends SettingKey> {
  key: K;
  section: SettingSection;
  /** The heading it stands under on its page. */
  group: string;
  label: string;
  /** One line: what it changes, where. */
  detail: string;
  scope: SettingScope;
  /** A project may set it for itself. */
  project?: true;
}
export interface SettingChoice { value: string; label: string; detail?: string }
export type SettingDef =
  | (Base<SettingKey> & { kind: 'choice'; choices: SettingChoice[] })
  | (Base<SettingKey> & { kind: 'number'; min: number; max: number; step: number; unit: string; presets: number[] })
  | (Base<SettingKey> & { kind: 'switch' })
  | (Base<SettingKey> & { kind: 'folder' })
  | (Base<SettingKey> & { kind: 'environment'; project: true });

/** What each setting is, in the order its page shows it. */
export const SETTINGS: SettingDef[] = [
  { key: 'general.start', section: 'general', group: 'Starting', label: 'When Robot Studio starts', detail: 'The project you were in last is always opened; this decides what you see first.', scope: 'user', kind: 'choice', choices: [{ value: 'project', label: 'The project', detail: 'Where you left it' }, { value: 'home', label: 'Home', detail: 'Recent projects, new and open' }] },
  { key: 'general.wheelZoom', section: 'general', group: 'Mouse', label: 'Turning the wheel forward', detail: 'In every view: the robot in 3D, the schematic, the PCB in 2D and 3D, the parts.', scope: 'user', kind: 'choice', choices: [{ value: 'in', label: 'Zooms in', detail: 'As in SolidWorks and KiCad' }, { value: 'out', label: 'Zooms out', detail: 'As in Fusion 360 and Inventor' }] },
  { key: 'general.dictation', section: 'general', group: 'Notes for the agent', label: 'The language you speak notes in', detail: 'What the microphone of a note listens for in a browser window. The desktop app on Windows uses Windows voice typing, which follows the language of Windows.', scope: 'user', kind: 'choice', choices: [{ value: 'auto', label: 'Automatic', detail: 'The language of this browser' }, { value: 'en-US', label: 'English' }, { value: 'fa-IR', label: 'Persian', detail: 'فارسی' }, { value: 'de-DE', label: 'German', detail: 'Deutsch' }, { value: 'ar-SA', label: 'Arabic', detail: 'العربية' }] },
  { key: 'robot.snapMove', section: 'robot', group: 'Snap', label: 'Moving a part', detail: 'How far a part or a sub-assembly jumps at a time while Snap is on, and a sliding joint.', scope: 'user', project: true, kind: 'number', min: 0.1, max: 100, step: 0.1, unit: 'mm', presets: [0.5, 1, 2, 5, 10] },
  { key: 'robot.snapTurn', section: 'robot', group: 'Snap', label: 'Turning a part', detail: 'How far the gizmo turns a part or a sub-assembly at a time while Snap is on.', scope: 'user', project: true, kind: 'number', min: 1, max: 90, step: 1, unit: '°', presets: [5, 15, 30, 45, 90] },
  { key: 'robot.snapJoint', section: 'robot', group: 'Snap', label: 'Turning a joint', detail: 'How far a joint turns at a time while Snap is on, dragged by a part or by its ring.', scope: 'user', project: true, kind: 'number', min: 0.5, max: 45, step: 0.5, unit: '°', presets: [1, 2, 5, 10, 15] },
  { key: 'robot.physics', section: 'robot', group: 'Control mode', label: 'Physics on when control mode starts', detail: 'Gravity, the ground and its parts touching each other act on the robot as it is driven; the switch in control mode still turns it off.', scope: 'user', kind: 'switch' },
  { key: 'schematic.pins', section: 'schematic', group: 'Sheets', label: 'Pins a sheet opens with', detail: 'What each unit shows when a page is opened; the dock switches it for the page.', scope: 'user', project: true, kind: 'choice', choices: [{ value: 'all', label: 'All pins', detail: 'Free pins ready to connect' }, { value: 'connected', label: 'Connected pins', detail: 'Only those on a net' }] },
  { key: 'schematic.wireCorners', section: 'schematic', group: 'Wires', label: 'Corners of a wire you draw', detail: 'How a wire drawn from a pin turns; Shift+Space switches it while you draw.', scope: 'user', project: true, kind: 'choice', choices: [{ value: 'square', label: 'Square', detail: 'Across and down' }, { value: 'diagonal', label: '45°', detail: 'Slanted corners' }] },
  { key: 'pcb.units', section: 'pcb', group: 'A new board', label: 'Measured in', detail: 'The units a new board is shown and typed in; Board setup changes them for one board.', scope: 'user', project: true, kind: 'choice', choices: [{ value: 'mm', label: 'Millimetres', detail: 'mm' }, { value: 'mil', label: 'Mils', detail: 'Thousandths of an inch' }, { value: 'in', label: 'Inches', detail: 'in' }] },
  { key: 'pcb.regions', section: 'pcb', group: 'A new board', label: 'Its copper regions are rebuilt', detail: 'When KiCad fills the pours of a new board again after a change.', scope: 'user', project: true, kind: 'choice', choices: [{ value: 'manual', label: 'When asked', detail: 'As Altium does: quick to edit' }, { value: 'auto', label: 'After every change', detail: 'Always current, slower' }] },
  { key: 'pcb.netNames', section: 'pcb', group: 'The board in 2D', label: 'Net names on the copper', detail: 'When a pad, a via or a track gets its net written on it as you zoom in.', scope: 'user', kind: 'choice', choices: [{ value: 'off', label: 'Never' }, { value: 'early', label: 'Early', detail: 'From 5 px' }, { value: 'readable', label: 'Readable', detail: 'From 7 px' }, { value: 'late', label: 'Large only', detail: 'From 10 px' }] },
  { key: 'code.fontSize', section: 'code', group: 'Editor', label: 'Font size', detail: 'The code in every editor: the Code place, a file in a window of its own, the Project place.', scope: 'user', kind: 'number', min: 10, max: 24, step: 1, unit: 'px', presets: [12, 13, 14, 16, 18] },
  { key: 'code.wordWrap', section: 'code', group: 'Editor', label: 'Wrap long lines', detail: 'A line longer than the editor continues on the next row instead of running off the right.', scope: 'user', kind: 'switch' },
  { key: 'code.minimap', section: 'code', group: 'Editor', label: 'Minimap', detail: 'A small picture of the whole file at the right edge of the editor.', scope: 'user', kind: 'switch' },
  { key: 'code.parameterHints', section: 'code', group: 'Editor', label: 'Parameter names in calls', detail: 'clangd writes the name of each parameter before the value it is given: pwm.setPWM(channel: 3, …).', scope: 'user', kind: 'switch' },
  { key: PYTHON_ENVIRONMENT_SETTING, section: 'code', group: 'Runtime', label: 'Python environment', detail: 'A shared Python environment ID from Settings → Environments. Clear it to use System Python.', scope: 'machine', kind: 'environment', project: true },
  { key: 'build.folder', section: 'build', group: 'Files', label: 'Where the build is written', detail: 'Export all writes a folder for each robot inside this one. Choosing another in Build is for that session.', scope: 'machine', kind: 'folder' },
];

export const settingDef = (key: string): SettingDef | undefined => SETTINGS.find((def) => def.key === key);
export const isSettingKey = (key: string): key is SettingKey => Object.hasOwn(SETTING_DEFAULTS, key);

/** A value checked against its setting; a wrong one is refused with what the setting takes. */
export function checkSetting(key: string, value: unknown): SettingValue {
  const def = settingDef(key);
  if (!def) throw new Error(`There is no setting "${key}". The settings are: ${SETTINGS.map((d) => d.key).join(', ')}.`);
  if (def.kind === 'choice') {
    if (!def.choices.some((choice) => choice.value === value)) throw new Error(`${key} is one of ${def.choices.map((choice) => `"${choice.value}"`).join(', ')}.`);
    return value as string;
  }
  if (def.kind === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < def.min || value > def.max) throw new Error(`${key} is a number from ${def.min} to ${def.max} ${def.unit}.`);
    return Number((Math.round(value / def.step) * def.step).toFixed(6));
  }
  if (def.kind === 'switch') {
    if (typeof value !== 'boolean') throw new Error(`${key} is true or false.`);
    return value;
  }
  if (def.kind === 'environment') {
    if (value !== '' && !isPythonEnvironmentId(value)) throw new Error(`${key} takes a Python environment ID from Settings → Environments, or "" for System Python.`);
    return value;
  }
  // A folder: an absolute path, or '' for the app's own place. Whether it exists is the server's to check.
  if (typeof value !== 'string' || value.length > 1024 || (value !== '' && !/^([a-zA-Z]:[\\/]|[\\/])/.test(value))) throw new Error(`${key} is the full path of a folder, or "" for the app's own folder.`);
  return value;
}

/**
 * A patch of values checked as a whole — null puts a setting back (to the person's for a project, to the default for the
 * person). `project` refuses a setting no project may set for itself. Nothing is applied when one value is wrong.
 */
export function checkSettingsPatch(patch: unknown, project: boolean): Record<string, SettingValue | null> {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Settings are an object of setting → value (null puts one back).');
  const out: Record<string, SettingValue | null> = {};
  for (const [key, value] of Object.entries(patch)) {
    const def = settingDef(key);
    if (!def) throw new Error(`There is no setting "${key}". The settings are: ${SETTINGS.map((d) => d.key).join(', ')}.`);
    if (project && !def.project) throw new Error(`${key} is the person's own, not a project's: set it for all projects. Settings a project may set: ${SETTINGS.filter((d) => d.project).map((d) => d.key).join(', ')}.`);
    if (!project && def.kind === 'environment') throw new Error(`${key} is set by each project. Set it with project scope.`);
    out[key] = value === null ? null : checkSetting(key, value);
  }
  return out;
}

/** Values as a file or an older version holds them: what is not a setting, or not a valid value, is left out. */
export function normalizeSettings(raw: unknown, project = false): SettingValues | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, SettingValue> = {};
  for (const [key, value] of Object.entries(raw)) {
    const def = settingDef(key);
    if (!def || (project ? !def.project : def.kind === 'environment')) continue;
    try {
      out[key] = checkSetting(key, value);
    } catch {
      // A value from a newer or a hand-edited file that this version cannot take: the setting keeps its default.
    }
  }
  return Object.keys(out).length ? (out as SettingValues) : undefined;
}

/** Values with a patch applied (null removes a key); undefined when nothing is left set. */
export function patchSettings(values: SettingValues | undefined, patch: Record<string, SettingValue | null>): SettingValues | undefined {
  const next: Record<string, SettingValue> = { ...values };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return Object.keys(next).length ? (next as SettingValues) : undefined;
}

/** Every setting as it is in effect: the default, then the person's own, then the project's. */
export function resolveSettings(person?: SettingValues, project?: SettingValues): Settings {
  return { ...SETTING_DEFAULTS, ...person, ...project } as Settings;
}

/** Where a setting's value comes from. */
export function settingSource(key: SettingKey, person?: SettingValues, project?: SettingValues): 'default' | 'person' | 'project' {
  if (project?.[key] !== undefined && settingDef(key)?.project) return 'project';
  return person?.[key] !== undefined ? 'person' : 'default';
}

/** How a value reads to a person: "15°", "Millimetres", "On", "The app's exports folder". */
export function settingText(key: SettingKey, value: SettingValue): string {
  const def = settingDef(key)!;
  if (def.kind === 'choice') return def.choices.find((choice) => choice.value === value)?.label ?? String(value);
  if (def.kind === 'number') return `${value}${def.unit === '°' ? '°' : ` ${def.unit}`}`;
  if (def.kind === 'switch') return value ? 'On' : 'Off';
  if (def.kind === 'environment') return value === '' ? 'System Python' : String(value);
  return value === '' ? "The app's exports folder" : String(value);
}

/** Screen pixels from which a net name is written on the copper; Infinity for never. */
export const NET_NAME_PX: Record<Settings['pcb.netNames'], number> = { off: Infinity, early: 5, readable: 7, late: 10 };
