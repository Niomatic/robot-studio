import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerCatalogTools } from './catalogTools';
import { registerStandardTools } from './standardTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-standard-tools-')));
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  const run = (command: Parameters<ProjectStore['dispatch']>[0]) => store.dispatch(command, 'test');
  registerStandardTools(tool, run);
  registerCatalogTools(tool, { store } as McpContext, run);
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Record<string, any>;
  return { store, call };
}

describe('standard library MCP tools (brief 134)', () => {
  it('tells an agent what there is: families, packages with their footprints and ratings, values and voltages', () => {
    const { call } = fixture();
    const all = call('list_standard_components');
    expect(all.families.map((family: { family: string }) => family.family)).toEqual(['resistor', 'capacitor', 'inductor']);
    const [resistors] = call('list_standard_components', { family: 'resistor' }).families;
    const chip = resistors.technologies[0];
    expect(chip).toMatchObject({ id: 'chip', mounting: 'surface-mount', symbol: 'resistor', tolerances_pct: [1, 5] });
    expect(chip.packages.find((pkg: { id: string }) => pkg.id === '0603')).toEqual({ id: '0603', name: '0603 (1608 metric)', footprint: 'Resistor_SMD:R_0603_1608Metric', pads: '0.8×0.95 mm', padPitch_mm: 1.65, power_W: 0.1, max_working_V: 75 });
    const [capacitors] = call('list_standard_components', { family: 'capacitor' }).families;
    expect(capacitors.technologies.find((technology: { id: string }) => technology.id === 'tantalum').polarised).toContain('positive end');
    expect(capacitors.technologies[0].dielectrics.map((item: { id: string }) => item.id)).toEqual(['x7r', 'x5r', 'c0g']);
  });

  it('makes the part for a choice, places it, and says what would be valid when the choice is not', () => {
    const { store, call } = fixture();
    const part = call('standard_component', { family: 'resistor', package: '0603', value: '10k' });
    expect(part).toMatchObject({ moduleId: 'std.r.0603.10k.1pct', name: '10 kΩ ±1 % thick-film resistor · 0603 (1608 metric)', symbol: { kind: 'resistor' }, footprint: { name: 'Resistor_SMD:R_0603_1608Metric', mounting: 'surface-mount' } });
    expect(store.project.parts).toEqual([]);
    const placed = call('standard_component', { family: 'capacitor', package: 'tant-b', value: 10e-6, voltage: 16, place: true, name: 'Bulk', boardId: 'PCB1' });
    expect(placed.part.id).toBe('C1');
    expect(store.project.parts[0]).toMatchObject({ id: 'C1', moduleId: 'std.c.tant-b.10u.16v', name: 'Bulk' });
    expect(store.lookup('std.c.tant-b.10u.16v')?.pins?.map((pin) => pin.name)).toEqual(['+', '−']);
    expect(() => call('standard_component', { family: 'resistor', package: '0603', value: '5k' })).toThrow('nearest are 4.99 kΩ and 5.1 kΩ');
    expect(() => call('standard_component', { family: 'capacitor', package: '0603', value: '100n' })).toThrow('rated voltage');
    expect(() => call('standard_component', { family: 'resistor', package: '0603', value: 'ten' })).toThrow('is not a value');
    // The catalog search leads to the library instead of listing thousands of parts.
    expect(call('search_catalog', { query: '10k resistor 0603' }).standardLibrary).toContain('standard_component');
    expect(call('search_catalog', { query: 'nema17' }).standardLibrary).toBeUndefined();
    expect(call('get_module', { moduleId: 'std.r.0603.10k.1pct' }).name).toContain('10 kΩ');
  });

  it('travels with the project: a standard part in use is a file of the package, and is made by the app again when it is opened', () => {
    const { store, call } = fixture();
    call('standard_component', { family: 'inductor', package: 'pwr-4x4', value: '4u7', place: true });
    store.flush();
    const files = store.listing().files.filter((file) => file.holds === 'module').map((file) => file.path);
    expect(files).toEqual(['library/passive/std.l.pwr-4x4.4u7.json']);
    const again = new ProjectStore(store.dataDir);
    expect(again.project.parts.map((part) => part.moduleId)).toEqual(['std.l.pwr-4x4.4u7']);
    expect(again.catalog.some((def) => def.id.startsWith('std.'))).toBe(false);
    expect(again.lookup('std.l.pwr-4x4.4u7')?.name).toContain('4.7 µH');
  });
});
