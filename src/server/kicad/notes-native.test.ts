import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import type { Project } from '@core/types';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

it('native KiCad reads the notes of a page and keeps them when it saves the schematic itself (brief 166)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project: Project = createProject('Notes native fixture');
  const catalog = new Map(BUILTIN_CATALOG.map((def) => [def.id, def]));
  const lookup = (id: string) => makeLookup(project, (wanted) => catalog.get(wanted))(id);
  const run = (command: Command) => { const outcome = applyCommand(project, command, lookup); project = outcome.project; return outcome.result; };
  const a = String(run({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1', schematic: { x: 100, y: 100 } }).id);
  const b = String(run({ type: 'part.add', moduleId: 'std.r.0603.4k7.1pct', boardId: 'PCB1', schematic: { x: 400, y: 100 } }).id);
  run({ type: 'net.connect', name: 'DIVIDER', pins: [{ partId: a, pinId: '2' }, { partId: b, pinId: '1' }], via: [[120, 260], [400, 260]] });
  run({ type: 'schematic.noConnect', pins: [{ partId: a, pinId: '1' }, { partId: b, pinId: '2' }], on: true });
  run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', x: 100, y: 320, text: 'Divider: "half" of VIN\nkeep R1 and R2 together', frame: true });
  run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', x: 100, y: 20, text: 'Plain note' });
  const generated = await generateSchematic(project, lookup);
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-notes-'));
  for (const [name, text] of Object.entries({ ...(generated.files ?? { 'robot.kicad_sch': generated.text }), ...generated.libraryFiles })) writeFileSync(join(folder, name), text);
  const root = join(folder, 'robot.kicad_sch');
  // KiCad loads it and finds nothing wrong with it…
  const out = join(folder, 'erc.json');
  await runKicad(cli.path, ['sch', 'erc', '--format', 'json', '--severity-error', '--output', out, root], { timeoutMs: 120_000, cwd: folder });
  const report = JSON.parse(readFileSync(out, 'utf8'));
  expect(report.sheets.flatMap((sheet: { violations: unknown[] }) => sheet.violations)).toEqual([]);
  // …and writes the notes back in its own form when it saves the file.
  await runKicad(cli.path, ['sch', 'upgrade', '--force', root], { timeoutMs: 120_000, cwd: folder });
  const saved = readFileSync(root, 'utf8');
  expect(saved).toContain(String.raw`(text "Divider: \"half\" of VIN\nkeep R1 and R2 together"`);
  expect(saved).toContain('(text "Plain note"');
  // KiCad indents with tabs: one frame on the page itself, the symbols' own rectangles deeper.
  expect(saved.match(/\n\t\(rectangle/g)).toHaveLength(1);
}, 240_000);
