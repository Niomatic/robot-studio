import { describe, expect, it } from 'vitest';
import { electricalFixture, fixtureLookup } from './fixture';
import { generateSchematic, schematicCircuit } from './schematic';

describe('KiCad schematic adapter', () => {
  it('exports real library symbols, electrical pins and named connections without changing the project', async () => {
    const project = electricalFixture();
    const before = JSON.stringify(project);
    const circuit = schematicCircuit(project, fixtureLookup(project));
    expect(circuit.filter((element) => element.type === 'schematic_component')).toHaveLength(2);
    expect(circuit.filter((element) => element.type === 'source_port')).toHaveLength(4);
    expect(circuit.filter((element) => element.type === 'source_port' && element.name === 'SIG').every((element) => element.is_bidirectional)).toBe(true);
    const generated = await generateSchematic(project, fixtureLookup(project));
    expect(generated.text).toContain('(kicad_sch');
    expect(generated.text).toContain('(lib_symbols');
    expect(generated.text).toContain('bidirectional');
    expect(generated.text.match(/\(global_label "SIGNAL"/g)).toHaveLength(2);
    for (const part of project.parts) {
      expect(generated.text).toContain(`(property "Reference" "${part.id}"`);
      expect(Object.values(generated.uuidParts)).toContain(part.id);
    }
    expect(JSON.stringify(project)).toBe(before);
  }, 30_000);

  it('rejects dangling pin references rather than silently dropping connections', async () => {
    const project = electricalFixture();
    project.nets[0].nodes[0].pinId = 'missing';
    await expect(generateSchematic(project, fixtureLookup(project))).rejects.toThrow('missing pin');
  });
});
