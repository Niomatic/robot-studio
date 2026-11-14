import { describe, expect, it } from 'vitest';
import { electricalFixture } from './fixture';
import { parseReport } from './report';

describe('KiCad report mapping', () => {
  it('reads sheet-nested ERC violations, maps UUIDs and scales coordinates', () => {
    const project = electricalFixture();
    const part = project.parts[0].id;
    const result = parseReport(JSON.stringify({ kicad_version: '9.0.5', coordinate_units: 'in', sheets: [{ path: '/Logic/', violations: [{ type: 'pin_to_pin', severity: 'error', description: 'Output conflict', items: [{ uuid: 'pin-uuid', description: 'Pin', pos: { x: 1, y: 2 } }] }] }] }), 'erc', project, { 'pin-uuid': part }, { 'pin-uuid': { partId: part, pinId: 'SIG' } });
    expect(result.ok).toBe(false);
    expect(result.findings[0]).toMatchObject({ parts: [part], nets: [project.nets[0].id], sheet: '/Logic/', items: [{ at: [25.4, 50.8] }] });
  });

  it('includes unconnected PCB items and never mistakes an unknown schema for a clean report', () => {
    const project = electricalFixture();
    const part = project.parts[0].id;
    const result = parseReport(JSON.stringify({ kicad_version: '9.0.5', coordinate_units: 'mm', violations: [], schematic_parity: [], unconnected_items: [{ type: 'unconnected_items', description: `Pad of ${part} [SIGNAL]`, severity: 'error', items: [] }] }), 'drc', project);
    expect(result.findings[0].parts).toEqual([part]);
    expect(result.ok).toBe(false);
    expect(() => parseReport('{}', 'drc', project)).toThrow('unsupported DRC report');
    expect(() => parseReport('broken', 'erc', project)).toThrow('valid JSON');
  });
});
