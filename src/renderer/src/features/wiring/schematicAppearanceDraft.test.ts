import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { applyCommand } from '@core/commands';
import { createProject } from '@core/project';
import { appearancePreview } from './schematicAppearanceDraft';

const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';

it('merges an open color edit with the latest agent avatar changes without touching project data', () => {
  let project = applyCommand(createProject(), { type: 'part.add', moduleId: 'motor.servo.ds3218' }, lookup).project;
  const target = { kind: 'part' as const, id: project.parts[0].id };
  project = applyCommand(project, { type: 'schematic.appearance.set', target, appearance: { icon: 'stepper', imageDataUrl: image } }, lookup).project;
  const before = structuredClone(project);
  expect(appearancePreview(project, lookup, target, { color: '#527fda' })).toEqual({ icon: 'stepper', imageDataUrl: image, color: '#527fda' });
  expect(project).toEqual(before);
});

it('distinguishes suppressing a group image from clearing a field back to inheritance', () => {
  let project = applyCommand(createProject(), { type: 'part.add', moduleId: 'motor.servo.ds3218' }, lookup).project;
  project = applyCommand(project, { type: 'schematic.appearance.set', target: { kind: 'group', id: 'actuators' }, appearance: { color: '#2c907e', imageDataUrl: image } }, lookup).project;
  const target = { kind: 'part' as const, id: project.parts[0].id };
  project = applyCommand(project, { type: 'schematic.appearance.set', target, appearance: { icon: 'stepper', imageDataUrl: null } }, lookup).project;
  expect(appearancePreview(project, lookup, target, { icon: undefined, imageDataUrl: undefined })).toMatchObject({ icon: 'servo', color: '#2c907e', imageDataUrl: image });
  expect(appearancePreview(project, lookup, target, { imageDataUrl: null }).imageDataUrl).toBeNull();
});
