import { expect, it } from 'vitest';
import { annotationContext } from './annotationContext';
import type { Annotation } from './annotations';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand, type Command } from './commands';
import { createProject, makeLookup } from './project';
import type { Project } from './types';

const library = new Map(BUILTIN_CATALOG.map((m) => [m.id, m]));
const lookupOf = (p: Project) => makeLookup(p, (id) => library.get(id));
const run = (p: Project, cmd: Command) => applyCommand(p, cmd, (id) => library.get(id));
const note = (target: Annotation['target'], place: Annotation['place'] = 'assembly'): Annotation => ({ id: 'AN1', text: 'x', place, target, status: 'queued', createdAt: '2026-11-19T00:00:00Z' });

it('tells the agent where a note was written and the particulars of what was picked (brief 209)', () => {
  let p = createProject('R');
  const leg = run(p, { type: 'assembly.create', name: 'Leg R1' });
  p = leg.project;
  const added = run(p, { type: 'part.add', moduleId: 'motor.stepper.nema17-40', name: 'Hip motor', assemblyId: leg.result.id as string });
  p = added.project;
  const mcu = run(p, { type: 'part.add', moduleId: 'controller.esp32-devkit-v1' });
  p = mcu.project;
  const id = added.result.id as string, u1 = mcu.result.id as string;
  p = run(p, { type: 'net.connect', pins: [{ partId: u1, pinId: 'D21' }, { partId: u1, pinId: 'D22' }], name: 'I2C_SDA' }).project;
  p = run(p, { type: 'firmware.write', partId: u1, path: 'main.ino', content: 'a\nb\nc\nd\ne\nf\ng\nh' } as Command).project;
  const lookup = lookupOf(p);

  const part = annotationContext(p, note({ kind: 'part', ids: [id], label: `${id} · Hip motor` }), lookup);
  expect(part.summary).toMatch(new RegExp(`^In Robot \\(the robot's 3D design.*\\) the person picked ${id} "Hip motor" \\(NEMA 17 stepper 42×40 mm \\(17HS4401\\), bought, Motion group\\) in Robot › Leg R1, and wrote about it:$`));
  expect(part.place).toEqual({ name: 'Robot', what: expect.stringContaining('3D design') });
  const facts = (part.picked as { parts: Record<string, unknown>[] }).parts[0];
  expect(facts).toEqual(expect.objectContaining({ id, name: 'Hip motor', group: 'Motion', where: 'Robot › Leg R1', bought: true, module: expect.objectContaining({ id: 'motor.stepper.nema17-40', category: expect.any(String) }), specs: expect.any(Object) }));

  const net = p.nets.find((n) => n.name === 'I2C_SDA')!;
  expect(annotationContext(p, note({ kind: 'net', ids: [net.id], label: 'Connection I2C_SDA' }, 'schematic'), lookup).picked).toEqual(expect.objectContaining({ net: expect.objectContaining({ name: 'I2C_SDA', pins: [`${u1}.D21`, `${u1}.D22`] }) }));

  const code = annotationContext(p, note({ kind: 'code', label: `${u1} · main.ino, line 6`, partId: u1, path: 'main.ino', line: 6 }, 'code'), lookup);
  expect(code.picked).toEqual(expect.objectContaining({ code: { controller: u1, file: 'main.ino', line: 6, text: 'f', around: ['3: c', '4: d', '5: e', '6: f', '7: g', '8: h'] } }));

  // What is gone is said to be gone, not guessed at.
  expect(annotationContext(p, note({ kind: 'part', ids: ['ZZ9'], label: 'ZZ9' }), lookup).picked).toEqual(expect.objectContaining({ gone: 'ZZ9 is no longer in the project' }));
  expect(annotationContext(p, note({ kind: 'place', label: 'The robot' }), lookup).summary).toMatch(/picked nothing in particular/);
});
