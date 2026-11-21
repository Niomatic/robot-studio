import { expect, it } from 'vitest';
import { buildPlan, shoppingCsv } from './build';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand, type Command } from './commands';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import type { ModuleLookup } from './types';

const catalog: ModuleLookup = (id) => BUILTIN_CATALOG.find((module) => module.id === id);
const motor = 'motor.servo.ds3218';
const wire = 'wire.single.22awg';
const url = 'https://example.com/parts/servo';
const estimate = { amount: 12.5, currency: 'AED', sourceUrl: url, checkedAt: '2026-11-21' };
const sample = (...commands: Command[]) => commands.reduce((project, command) => applyCommand(project, command, catalog).project, createProject('Test robot'));

it('keeps estimates optional and projects each priced module onto its own part or wire line', () => {
  const anchors = sample(
    { type: 'part.add', moduleId: motor, position: [0, 0, 0] },
    { type: 'part.add', moduleId: motor, position: [2000, 0, 0] },
  );
  const route = anchors.parts.map(({ id }) => ({ partId: id }));
  const project = applyCommand(anchors, { type: 'part.add', moduleId: wire, route, length: 2000 }, catalog).project;
  const plan = buildPlan(project, catalog);
  expect(plan.buy[0]).toMatchObject({ moduleId: motor, quantity: 2 });
  expect(plan.buy[0]).not.toHaveProperty('purchase');
  expect(plan.wires[0]).not.toHaveProperty('purchase');
  const first = applyCommand(project, { type: 'purchase.set', moduleId: motor, url, estimate }, catalog).project;
  const wireEstimate = { amount: 1.25, currency: 'USD', sourceUrl: 'https://example.com/wire/roll' };
  const priced = applyCommand(first, { type: 'purchase.set', moduleId: wire, estimate: wireEstimate }, catalog).project;
  const updated = buildPlan(priced, catalog);
  expect(updated.buy[0].purchase).toEqual({ url, estimate });
  expect(updated.wires[0]).toMatchObject({ moduleId: wire, total_mm: 2000, purchase: { estimate: wireEstimate } });
  expect(shoppingCsv(updated)).toEqual(shoppingCsv(plan));
});

it('changes only the supplied procurement detail and persists the result in the project package', () => {
  const first = sample({ type: 'purchase.set', moduleId: motor, url });
  const updated = applyCommand(first, { type: 'purchase.set', moduleId: motor, estimate: { ...estimate, currency: 'aed' } }, catalog).project;
  expect(first.purchases).toEqual([{ moduleId: motor, url }]);
  expect(updated.purchases).toEqual([{ moduleId: motor, url, estimate }]);
  const packed = packProject({ project: updated, library: [], generator: 'test' });
  const restored = normalizeProject(unpackProject(readManifest(toJson(packed.manifest)), (path) => packed.texts[path]).project);
  expect(restored.purchases).toEqual(updated.purchases);
  const cleared = applyCommand(restored, { type: 'purchase.set', moduleId: motor, estimate: null }, catalog).project;
  expect(cleared.purchases).toEqual([{ moduleId: motor, url }]);
  expect(applyCommand(cleared, { type: 'purchase.set', moduleId: motor, url: null }, catalog).project.purchases).toBeUndefined();
});

it('rejects invalid command values and discards invalid saved fields independently', () => {
  const project = sample();
  const set = (patch: Pick<Extract<Command, { type: 'purchase.set' }>, 'url' | 'estimate'>) => applyCommand(project, { type: 'purchase.set', moduleId: motor, ...patch }, catalog);
  expect(() => set({ url: 'javascript:alert(1)' })).toThrow(/HTTP or HTTPS/);
  expect(() => set({ url: 'https://user:secret@example.com/part' })).toThrow(/without credentials/);
  expect(() => set({ estimate: { ...estimate, amount: Number.POSITIVE_INFINITY } })).toThrow(/finite/);
  expect(() => set({ estimate: { ...estimate, amount: -3 } })).toThrow(/non-negative/);
  expect(() => set({ estimate: { ...estimate, currency: '$' } })).toThrow(/currency/);
  expect(() => set({ estimate: { ...estimate, sourceUrl: '' } })).toThrow(/HTTP or HTTPS/);
  expect(() => set({ estimate: { ...estimate, checkedAt: '2026-02-30' } })).toThrow(/calendar date/);
  const raw = { ...project, purchases: [
    { moduleId: motor, url, estimate: { ...estimate, sourceUrl: 'file:///private.txt' } },
    { moduleId: wire, url: 'data:text/html,test', estimate },
  ] };
  expect(normalizeProject(raw).purchases).toEqual([{ moduleId: motor, url }, { moduleId: wire, estimate }]);
});
