import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { applyPcbConfigurationCommand } from '@core/commands/pcbConfiguration';
import type { PcbEngineeringSpec } from '@core/pcbEngineeringSpec';
import type { PcbNetClasses } from '@core/pcbNetClasses';
import { boardConfigurationChanges, boardConfigurationDraft, boardConfigurationError } from './boardConfigurationDraft';

const profile = (): PcbEngineeringSpec => ({ temperatureRise: 20, ambient: 40, minCopper: .03, minPlating: .025, widthTolerance: .1, drillTolerance: .05, currents: [{ netId: 'N1', current: 3.5 }], notes: ['Prototype assumptions; physical validation required.'], sources: ['https://example.com/fabricator-specification'] });
const classes = (): PcbNetClasses => ({ classes: [{ id: 'POWER', name: 'Power', trackWidth: .6, minWidth: .5, maxWidth: 1.2, clearance: .25 }], assignments: [{ netId: 'N1', classId: 'POWER' }] });

describe('PCB configuration dialog patches', () => {
  it('sends only edited nested settings and their resolved old values', () => {
    const pcb = createProject('Board').pcb, before = boardConfigurationDraft(pcb), after = structuredClone(before);
    after.stackup.copperLayers = 4; after.rules.clearance = 0.3;
    expect(boardConfigurationChanges(before, after)).toEqual({ configuration: { stackup: { copperLayers: 4 }, rules: { clearance: 0.3 } }, expected: { stackup: { copperLayers: 2 }, rules: { clearance: 0.2 } } });
    expect(boardConfigurationChanges(before, before)).toBeNull();
    expect(pcb.stackup).toBeUndefined();
  });
  it('captures holes independently without overwriting unrelated rules or dimensions', () => {
    const before = boardConfigurationDraft(createProject('Board').pcb), after = structuredClone(before);
    after.holes.push({ id: 'H1', at: [10, 10], diameter: 3.4 });
    const change = boardConfigurationChanges(before, after)!;
    expect(Object.keys(change.configuration)).toEqual(['holes']);
    expect(change.expected).toEqual({ holes: [] });
    after.holes[0].at[0] = 30;
    expect(change.configuration.holes![0].at).toEqual([10, 10]);
  });
  it('rejects invalid geometry and removing copper layers that still carry tracks', () => {
    const pcb = createProject('Board').pcb;
    pcb.stackup = { copperLayers: 4, thickness: 1.6 };
    pcb.traces.push({ id: 'TR1', netId: 'N1', layer: 'inner1', width: .25, points: [[5, 5], [20, 5]] });
    const before = boardConfigurationDraft(pcb), draft = structuredClone(before);
    draft.stackup.copperLayers = 2;
    expect(boardConfigurationError(pcb, before, draft)).toContain('disabled copper layer');
    draft.stackup.copperLayers = 4; draft.holes.push({ id: 'H1', at: [0, 0], diameter: 3.4 });
    expect(boardConfigurationError(pcb, before, draft)).toContain('inside');
  });
  it('validates current settings plus edited fields when another agent changes the stack or holes', () => {
    const pcb = createProject('Concurrent settings').pcb, before = boardConfigurationDraft(pcb), draft = structuredClone(before);
    pcb.stackup = { copperLayers: 4, thickness: 1.6 };
    pcb.traces.push({ id: 'TR1', netId: 'N1', layer: 'inner1', width: .25, points: [[5, 5], [20, 5]] });
    pcb.holes = [{ id: 'H1', at: [10, 10], diameter: 3.4 }];
    draft.width += 10;
    expect(boardConfigurationError(pcb, before, draft)).toBeNull();
    expect(boardConfigurationChanges(before, draft)).toEqual({ configuration: { width: draft.width }, expected: { width: before.width } });
  });
  it('merges edited rule fields with current concurrent rules before checking validity', () => {
    const pcb = createProject('Concurrent rules').pcb, before = boardConfigurationDraft(pcb), draft = structuredClone(before);
    pcb.rules = { viaDrill: .8, viaDiameter: 1.2 };
    draft.rules.clearance = .3;
    expect(boardConfigurationError(pcb, before, draft)).toBeNull();
    draft.rules.viaDiameter = .9;
    expect(boardConfigurationError(pcb, before, draft)).toContain('Via diameter');
  });
  it('roundtrips an untouched engineering profile while applying an unrelated board edit', () => {
    const project = createProject('Profile roundtrip'); project.pcb.engineering = profile();
    const before = boardConfigurationDraft(project.pcb), draft = structuredClone(before), saved = structuredClone(project.pcb.engineering);
    draft.width += 10;
    const change = boardConfigurationChanges(before, draft)!;
    expect(change.configuration).toEqual({ width: draft.width });
    applyPcbConfigurationCommand(project, { type: 'pcb.configure', ...change });
    expect(project.pcb.engineering).toEqual(saved);
    expect(boardConfigurationDraft(project.pcb).engineering).toEqual(saved);
    expect(boardConfigurationChanges(before, before)).toBeNull();
  });
  it('edits a complete profile with CAS, preserves all other assumptions and allows concurrent unrelated settings', () => {
    const project = createProject('Profile CAS'); project.pcb.engineering = profile();
    const before = boardConfigurationDraft(project.pcb), draft = structuredClone(before);
    draft.engineering!.currents[0].current = 4;
    const change = boardConfigurationChanges(before, draft)!;
    expect(Object.keys(change.configuration)).toEqual(['engineering']);
    project.pcb.width += 15; project.pcb.rules = { clearance: .3 };
    expect(boardConfigurationError(project.pcb, before, draft)).toBeNull();
    applyPcbConfigurationCommand(project, { type: 'pcb.configure', ...change });
    expect(project.pcb.engineering).toEqual({ ...profile(), currents: [{ netId: 'N1', current: 4 }] });
    expect(project.pcb.rules.clearance).toBe(.3); expect(project.pcb.width).toBe(before.width + 15);
    draft.engineering!.notes.push('Unsubmitted local edit');
    expect(project.pcb.engineering.notes).toHaveLength(1);
  });
  it('rejects same-profile races atomically instead of overwriting another agent current budget', () => {
    const project = createProject('Profile race'); project.pcb.engineering = profile();
    const before = boardConfigurationDraft(project.pcb), draft = structuredClone(before);
    draft.engineering!.ambient = 45; draft.width += 10;
    project.pcb.engineering.currents[0].current = 2;
    const saved = structuredClone(project);
    expect(() => applyPcbConfigurationCommand(project, { type: 'pcb.configure', ...boardConfigurationChanges(before, draft)! })).toThrow(/engineering changed/);
    expect(project).toEqual(saved);
  });
  it('removes an explicit profile through a null patch with its original profile precondition', () => {
    const project = createProject('Remove limits'); project.pcb.engineering = profile();
    const before = boardConfigurationDraft(project.pcb), draft = structuredClone(before); draft.engineering = null;
    const change = boardConfigurationChanges(before, draft)!;
    expect(change.configuration).toEqual({ engineering: null }); expect(change.expected.engineering).toEqual(profile());
    applyPcbConfigurationCommand(project, { type: 'pcb.configure', ...change });
    expect(Object.hasOwn(project.pcb, 'engineering')).toBe(false);
    expect(boardConfigurationDraft(project.pcb).engineering).toBeNull();
  });
  it('keeps absent limits absent and rejects blank or invalid explicit limits before Apply', () => {
    const pcb = createProject('Explicit assumptions').pcb, before = boardConfigurationDraft(pcb), draft = structuredClone(before);
    expect(before.engineering).toBeNull();
    draft.engineering = profile(); draft.engineering.minPlating = NaN;
    expect(boardConfigurationError(pcb, before, draft)).toContain('minPlating');
    draft.engineering = profile(); draft.engineering.currents[0].current = -1;
    expect(boardConfigurationError(pcb, before, draft)).toContain('current');
    expect(pcb.engineering).toBeUndefined();
  });
  it('replaces net classes with their complete original CAS while preserving unrelated edits', () => {
    const project = createProject('Net classes');
    project.parts = [{ id: 'J1', moduleId: 'header', name: 'J1', boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }];
    project.nets = [{ id: 'N1', name: 'Power', nodes: [{ partId: 'J1', pinId: '1' }] }];
    project.pcb.netClasses = classes();
    const before = boardConfigurationDraft(project.pcb), draft = structuredClone(before);
    draft.netClasses!.classes[0].trackWidth = .7;
    const patch = boardConfigurationChanges(before, draft)!;
    expect(patch.configuration).toEqual({ netClasses: { ...classes(), classes: [{ ...classes().classes[0], trackWidth: .7 }] } });
    expect(patch.expected.netClasses).toEqual(classes());
    project.pcb.rules = { clearance: .3 }; project.pcb.width += 10;
    expect(boardConfigurationError(project.pcb, before, draft)).toBeNull();
    applyPcbConfigurationCommand(project, { type: 'pcb.configure', ...patch });
    expect(project.pcb.rules.clearance).toBe(.3); expect(project.pcb.width).toBe(before.width + 10);
    draft.netClasses!.classes[0].name = 'Unsubmitted';
    expect(project.pcb.netClasses!.classes[0].name).toBe('Power');
  });
  it('does not overwrite concurrently assigned nets and supports explicit class removal', () => {
    const pcb = createProject('Class draft').pcb, before = boardConfigurationDraft(pcb), draft = structuredClone(before);
    expect(before.netClasses).toBeNull(); draft.width += 10;
    pcb.netClasses = classes();
    expect(boardConfigurationChanges(before, draft)!.configuration).toEqual({ width: draft.width });
    expect(boardConfigurationError(pcb, before, draft)).toBeNull();
    const current = boardConfigurationDraft(pcb), removal = structuredClone(current); removal.netClasses = null;
    expect(boardConfigurationChanges(current, removal)).toEqual({ configuration: { netClasses: null }, expected: { netClasses: classes() } });
    removal.netClasses = classes(); removal.netClasses.classes[0].minWidth = 2;
    expect(boardConfigurationError(pcb, current, removal)).toMatch(/width/i);
    expect(pcb.netClasses).toEqual(classes());
  });
  it('changes the board-wide display unit without converting or resubmitting physical dimensions', () => {
    const project = createProject('Unit preference'), before = boardConfigurationDraft(project.pcb), draft = structuredClone(before);
    draft.units = 'mil';
    const patch = boardConfigurationChanges(before, draft)!;
    expect(patch).toEqual({ configuration: { units: 'mil' }, expected: { units: 'mm' } });
    const physical = structuredClone(project.pcb);
    applyPcbConfigurationCommand(project, { type: 'pcb.configure', ...patch });
    expect(project.pcb).toEqual({ ...physical, units: 'mil' });
    draft.units = 'in';
    expect(boardConfigurationError(project.pcb, before, draft)).toBeNull();
    expect(boardConfigurationChanges(before, draft)!.configuration).toEqual({ units: 'in' });
  });
});
