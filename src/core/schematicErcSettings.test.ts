import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import { ercSourceKey } from './schematicErc';
import { DEFAULT_PIN_MAP, ERC_PIN_KINDS, ercPinMap, ercSeverities, kicadErcSection, normalizeErcSettings } from './schematicErcSettings';

describe('the rule check settings (brief 166, S3)', () => {
  it('keeps only what differs from KiCad, refuses what KiCad could not read, and writes only the changes', () => {
    expect(normalizeErcSettings({ severities: { pin_not_connected: 'error' }, pinMap: DEFAULT_PIN_MAP })).toBeUndefined();
    expect(normalizeErcSettings({ severities: { four_way_junction: 'warning' } })).toEqual({ severities: { four_way_junction: 'warning' } });
    expect(() => normalizeErcSettings({ severities: { no_such_rule: 'error' } })).toThrow(/no rule no_such_rule/);
    expect(() => normalizeErcSettings({ severities: { pin_not_connected: 'fatal' } })).toThrow(/error, warning, ignore/);
    const lopsided = DEFAULT_PIN_MAP.map((row) => [...row]);
    lopsided[1][0] = 2;
    expect(() => normalizeErcSettings({ pinMap: lopsided })).toThrow(/both cells/);
    expect(() => normalizeErcSettings({ pinMap: [[0]] })).toThrow(/12 rows of 12/);
    expect(kicadErcSection(undefined)).toEqual({});
    expect(kicadErcSection({ severities: { four_way_junction: 'warning' } })).toEqual({ rule_severities: { four_way_junction: 'warning' } });
  });

  it('is one Undo step, travels in the package, and makes an earlier check out of date', () => {
    const project = createProject('ERC settings');
    const lookup = () => undefined;
    const before = ercSourceKey(project, lookup);
    const map = DEFAULT_PIN_MAP.map((row) => [...row]);
    const out = ERC_PIN_KINDS.indexOf('output');
    map[out][out] = 1;
    const set = applyCommand(project, { type: 'schematic.erc.settings', severities: { pin_not_connected: 'warning', four_way_junction: 'ignore' }, pinMap: map }, lookup);
    // Ignore is already KiCad's word for a four-way junction: nothing is stored for it.
    expect(set.project.ercSettings).toEqual({ severities: { pin_not_connected: 'warning' }, pinMap: map });
    expect(ercSeverities(set.project.ercSettings).pin_not_connected).toBe('warning');
    expect(ercPinMap(set.project.ercSettings)[out][out]).toBe(1);
    expect(ercSourceKey(set.project, lookup)).not.toBe(before);
    const pkg = packProject({ project: set.project, library: [], generator: 'test' });
    const back = normalizeProject(unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path], (path) => pkg.binaries[path]).project);
    expect(back.ercSettings).toEqual(set.project.ercSettings);
    // A severity set back to null is KiCad's again; reset takes everything back.
    const one = applyCommand(set.project, { type: 'schematic.erc.settings', severities: { pin_not_connected: null } }, lookup);
    expect(one.project.ercSettings).toEqual({ pinMap: map });
    expect(applyCommand(one.project, { type: 'schematic.erc.settings', reset: true }, lookup).project.ercSettings).toBeUndefined();
    expect(() => applyCommand(project, { type: 'schematic.erc.settings', severities: { nothing: 'error' } }, lookup)).toThrow(/no rule nothing/);
  });
});
