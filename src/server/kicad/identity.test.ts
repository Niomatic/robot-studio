import { afterEach, expect, it, vi } from 'vitest';
import * as sidecar from '../eda/sidecar';
import { electricalFixture, fixtureLookup } from './fixture';
import { generateSchematic } from './schematic';

afterEach(() => vi.restoreAllMocks());

it.each(['duplicate-number', 'duplicate-uuid', 'missing-uuid'] as const)('fails closed when the converter returns %s on otherwise valid symbol/library pins', async (fault) => {
  const project = electricalFixture();
  const symbols = project.parts.map((part, i) => ({ libraryId: `lib${i}`, uuid: `symbol${i}`, properties: [{ key: 'Reference', value: part.id }], pins: [{ numberString: '1', uuid: `pin${i}a` }, { numberString: '2', uuid: `pin${i}b` }] }));
  if (fault === 'duplicate-number') symbols[1].pins[1].numberString = '1';
  if (fault === 'duplicate-uuid') symbols[1].pins[1].uuid = symbols[0].pins[0].uuid;
  if (fault === 'missing-uuid') symbols[1].uuid = '';
  const output = { symbols, globalLabels: [{}, {}], libSymbols: { symbols: symbols.map((symbol) => ({ libraryId: symbol.libraryId, subSymbols: [{ pins: [{ numberString: '1' }, { numberString: '2' }] }] })) }, getString: () => '(kicad_sch)' };
  class Converter { runUntilFinished() {} getOutput() { return output; } }
  vi.spyOn(sidecar, 'loadEda').mockResolvedValue({ CircuitJsonToKicadSchConverter: Converter } as unknown as sidecar.EdaModules);
  // Labels at both pins, as the faked converter returns them; the identity checks are the same with the sheet's drawing.
  await expect(generateSchematic(project, fixtureLookup(project), { drawing: false })).rejects.toThrow(fault === 'duplicate-number' ? /schematic pin identities/ : /schematic UUID identity/);
});
