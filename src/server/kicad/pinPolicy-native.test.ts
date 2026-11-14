import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { electricalFixture, fixtureLookup } from './fixture';
import { generateSchematic } from './schematic';
import { writeCarrierFiles } from './carrierFiles';
import { locateKicad } from './locator';
import { runKicad } from './process';

it('native source ERC accepts an actual battery return and unused signal NCs, but retains a missing required ground', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const project = electricalFixture(), battery = project.customModules[0];
  battery.electricalRole = 'battery';
  battery.pins = [{ id: '+', name: 'Positive', kind: 'power_out', voltage: 5 }, { id: '-', name: 'Return', kind: 'ground' }];
  const device = { ...structuredClone(battery), id: 'test.powered', electricalRole: 'module' as const, pins: [
    { id: 'V', name: 'Supply', kind: 'power_in' as const, vmin: 4.5, vmax: 5.5 },
    { id: 'G', name: 'Ground', kind: 'ground' as const },
    { id: 'IO', name: 'Unused IO', kind: 'io' as const },
  ] };
  project.customModules.push(device); project.parts[1].moduleId = device.id;
  const [source, sink] = project.parts;
  project.nets = [
    { id: '5V', name: '+5V', nodes: [{ partId: source.id, pinId: '+' }, { partId: sink.id, pinId: 'V' }] },
    { id: 'GND', name: 'GND', nodes: [{ partId: source.id, pinId: '-' }, { partId: sink.id, pinId: 'G' }] },
  ];
  for (const missingGround of [false, true]) {
    if (missingGround) project.nets[1].nodes.pop();
    const folder = mkdtempSync(join(tmpdir(), 'robot native source policy-'));
    const generated = await generateSchematic(project, fixtureLookup(project));
    writeCarrierFiles(folder, generated);
    expect(generated.pinPolicy!.pins.find((pin) => pin.partId === sink.id && pin.pinId === 'IO')!.intentionalNoConnect).toBe(true);
    expect(generated.pinPolicy!.pins.find((pin) => pin.partId === sink.id && pin.pinId === 'G')!.intentionalNoConnect).toBe(false);
    expect(generated.pinPolicy!.pins.find((pin) => pin.partId === source.id && pin.pinId === '-')!.batteryReturnSource).toBe(true);
    const reportPath = join(folder, 'erc.json');
    const native = await runKicad(cli.path, ['sch', 'erc', '--format', 'json', '--severity-all', '--exit-code-violations', '--output', reportPath, join(folder, 'robot.kicad_sch')], { timeoutMs: 120_000, cwd: folder });
    const findings = JSON.parse(readFileSync(reportPath, 'utf8')).sheets.flatMap((sheet: { violations: { type: string; description: string }[] }) => sheet.violations);
    if (!missingGround) { expect(findings, native.stderr).toEqual([]); expect(native.code).toBe(0); }
    else { expect(native.code).toBe(5); expect(findings.some((finding: { type: string }) => finding.type === 'pin_not_connected')).toBe(true); }
    writeFileSync(join(folder, 'pin-policy.json'), JSON.stringify(generated.pinPolicy, null, 2));
  }
}, 120_000);
