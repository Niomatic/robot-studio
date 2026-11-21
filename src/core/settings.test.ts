import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import { SETTINGS, SETTING_DEFAULTS, checkSetting, checkSettingsPatch, normalizeSettings, patchSettings, resolveSettings, settingSource, settingText } from './settings';

const none = () => undefined;

describe('the settings table', () => {
  it('describes every setting that has a default, once, and every default passes its own check', () => {
    expect(SETTINGS.map((def) => def.key).sort()).toEqual(Object.keys(SETTING_DEFAULTS).sort());
    for (const def of SETTINGS) expect(checkSetting(def.key, SETTING_DEFAULTS[def.key])).toBe(SETTING_DEFAULTS[def.key]);
  });

  it('refuses what a setting does not take, with what it does', () => {
    expect(() => checkSetting('robot.snapMove', 0)).toThrow(/0.1 to 100 mm/);
    expect(() => checkSetting('pcb.units', 'cm')).toThrow(/"mm", "mil", "in"/);
    expect(() => checkSetting('code.wordWrap', 'yes')).toThrow(/true or false/);
    expect(() => checkSetting('build.folder', 'exports')).toThrow(/full path/);
    expect(() => checkSetting('nothing', 1)).toThrow(/no setting "nothing"/);
    // A number is put on its step.
    expect(checkSetting('robot.snapJoint', 2.4)).toBe(2.5);
    expect(checkSetting('build.folder', 'D:\\Builds')).toBe('D:\\Builds');
  });

  it('lets a project set only the settings marked for it, and checks a whole patch before any of it', () => {
    expect(checkSettingsPatch({ 'robot.snapMove': 5, 'schematic.pins': null }, true)).toEqual({ 'robot.snapMove': 5, 'schematic.pins': null });
    expect(() => checkSettingsPatch({ 'robot.snapMove': 5, 'code.fontSize': 16 }, true)).toThrow(/person's own/);
    expect(() => checkSettingsPatch({ 'code.fontSize': 99 }, false)).toThrow(/10 to 24/);
  });

  it('takes the project over the person, the person over the default', () => {
    const person = { 'robot.snapMove': 2, 'code.fontSize': 15 };
    const project = { 'robot.snapMove': 5 };
    const settings = resolveSettings(person, project);
    expect(settings['robot.snapMove']).toBe(5);
    expect(settings['code.fontSize']).toBe(15);
    expect(settings['pcb.units']).toBe('mm');
    expect(settingSource('robot.snapMove', person, project)).toBe('project');
    expect(settingSource('code.fontSize', person, project)).toBe('person');
    expect(settingSource('pcb.units', person, project)).toBe('default');
    expect(settingText('robot.snapTurn', 15)).toBe('15°');
    expect(settingText('pcb.units', 'mil')).toBe('Mils');
  });

  it('reads a file leniently: what is not a setting, or not valid, keeps its default', () => {
    expect(normalizeSettings({ 'robot.snapMove': 3, 'robot.nothing': 1, 'pcb.units': 'cm' })).toEqual({ 'robot.snapMove': 3 });
    expect(normalizeSettings({ 'code.fontSize': 14, 'robot.snapMove': 3 }, true)).toEqual({ 'robot.snapMove': 3 });
    expect(normalizeSettings('nonsense')).toBeUndefined();
    expect(patchSettings({ 'robot.snapMove': 3 }, { 'robot.snapMove': null })).toBeUndefined();
  });
});

describe('what a project sets for itself', () => {
  it('is one command, one Undo step, kept in the project and in its package', () => {
    const project = createProject('Settings');
    const { project: set } = applyCommand(project, { type: 'settings.project', values: { 'robot.snapMove': 5, 'pcb.units': 'mil' } }, none);
    expect(set.preferences).toEqual({ 'robot.snapMove': 5, 'pcb.units': 'mil' });
    expect(project.preferences).toBeUndefined();
    const { project: back } = applyCommand(set, { type: 'settings.project', values: { 'robot.snapMove': null, 'pcb.units': null } }, none);
    expect(back.preferences).toBeUndefined();
    expect(() => applyCommand(set, { type: 'settings.project', values: { 'code.fontSize': 20 } }, none)).toThrow(/person's own/);

    const pkg = packProject({ project: set, library: [], generator: 'test' });
    const file = pkg.manifest.files.find((entry) => entry.path === 'settings.json');
    expect(file?.holds).toBe('project');
    const read = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]);
    expect(normalizeProject(read.project).preferences).toEqual({ 'robot.snapMove': 5, 'pcb.units': 'mil' });
    // A project that sets nothing writes no such file.
    expect(packProject({ project, library: [], generator: 'test' }).manifest.files.some((entry) => entry.path === 'settings.json')).toBe(false);
  });

  it('drops what a project may not set when it is read', () => {
    expect(normalizeProject({ ...createProject(), preferences: { 'code.fontSize': 18, 'schematic.pins': 'connected' } }).preferences).toEqual({ 'schematic.pins': 'connected' });
  });

  it('stores only the environment ID in the project package and clears it for System Python', () => {
    const id = 'e66250f3-072a-4db1-93b0-bb5735a44e6b';
    const { project } = applyCommand(createProject(), { type: 'settings.project', values: { 'code.environment': id } }, none);
    const pkg = packProject({ project, library: [], generator: 'test' });
    const read = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]);
    expect(normalizeProject(read.project).preferences).toEqual({ 'code.environment': id });
    expect(checkSettingsPatch({ 'code.environment': null }, true)).toEqual({ 'code.environment': null });
    expect(() => checkSettingsPatch({ 'code.environment': id }, false)).toThrow(/each project/);
    expect(() => checkSettingsPatch({ 'code.environment': 'C:\\Python312\\python.exe' }, true)).toThrow(/environment ID/);
  });

  it('gives a new board the units and region rebuilding asked for', () => {
    const { project } = applyCommand(createProject(), { type: 'board.create', name: 'Sensor', units: 'mil', regionRebuild: 'auto' }, none);
    const board = project.boards!.find((b) => b.name === 'Sensor')!;
    expect(board.pcb!.units).toBe('mil');
    expect(board.pcb!.regionRebuild).toBe('auto');
    const { project: plain } = applyCommand(createProject(), { type: 'board.create', name: 'Plain', units: 'mm' }, none);
    expect(plain.boards!.find((b) => b.name === 'Plain')!.pcb!.units).toBeUndefined();
  });
});
