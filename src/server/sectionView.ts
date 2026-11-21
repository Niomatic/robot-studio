import { z } from 'zod';
import type { Project } from '@core/types';
import { defaultSectionView, type SectionView } from '@core/view/section';
import { parseView } from '@core/windows';

const vector = z.tuple([z.number(), z.number(), z.number()]);
const normal = vector.refine((value) => {
  const lengthSquared = value.reduce((sum, component) => sum + component * component, 0);
  return lengthSquared > 0 && Number.isFinite(lengthSquared);
}, 'Section face normal must have a finite, nonzero length.');

const plane = z.strictObject({
  axis: z.enum(['x', 'y', 'z']),
  offset: z.number().describe('Offset in mm. Zero passes through the model center or the reference face origin.'),
  rotation: vector.describe('Rotation around model X, Y and Z in degrees.'),
  flipped: z.boolean().describe('Keep the opposite side of the plane.'),
  reference: z.strictObject({ origin: vector, normal }).optional().describe('Planar face origin in mm and its normal, in model coordinates.'),
});

const index = z.number().int().min(0).max(2);
const target = z.string().max(131).describe('Viewport: robot (including its focused assembly), assembly:<id>, part:<id>, design:<module id>, or a new-design window ID.');
const settings = z.strictObject({
  enabled: z.boolean(),
  planes: z.array(plane).min(1).max(3).describe('Replace the section planes in order. Supply one to three planes.'),
  activeIndex: index.describe('Plane selected in the Section View panel, indexed from zero.'),
  showCap: z.boolean(),
  showPlane: z.boolean().describe('Show the plane manipulator in the viewport.'),
  offsetMethod: z.enum(['section', 'preset']).describe('Measure offset along the rotated plane normal or the original axis or face normal.'),
  mode: z.enum(['planar', 'corner']).describe('Planar clips on any plane, corner clips the common corner of the planes.'),
});

export const sectionViewInput = settings.partial().extend({
  target: target.optional(),
  reset: z.boolean().optional().describe('Start from the default section settings before applying the supplied options.'),
  look: index.optional().describe('Align the open viewport to the specified plane, indexed from zero. Section View must be enabled.'),
}).describe('Section View for a mechanical 3D viewport. Omitted settings stay as they are.');

const sectionMap = z.record(target, settings);

function checkTarget(project: Project, target: string): void {
  if (target === 'robot') return;
  const view = parseView(target);
  if (view && 'assembly' in view && project.assemblies.some((assembly) => assembly.id === view.assembly)) return;
  if (view && 'part' in view) {
    const part = project.parts.find((part) => part.id === view.part);
    if (part && !part.route && !project.customModules.some((module) => module.id === part.moduleId && module.board)) return;
  }
  if (view && 'design' in view && project.customModules.some((module) => module.id === view.design && !module.board)) return;
  if (view && 'newDesign' in view) return;
  throw new Error('Choose a mechanical section viewport from the open project.');
}

function checkIndex(value: number, section: SectionView): void {
  if (value >= section.planes.length) throw new Error(`Section plane ${value + 1} does not exist in this viewport.`);
}

/** Validate a renderer's complete viewport settings before sharing them. */
export function updateSectionViews(project: Project, current: Record<string, SectionView> | undefined, value: unknown): Record<string, SectionView> | undefined {
  if (value === undefined) return current;
  const updates = sectionMap.parse(value);
  for (const [target, section] of Object.entries(updates)) {
    checkTarget(project, target);
    checkIndex(section.activeIndex, section);
  }
  return { ...current, ...updates };
}

/** Apply a partial MCP request, validating it before navigating or updating the viewport. */
export function sectionViewCommand(project: Project, views: Record<string, SectionView> | undefined, input: z.infer<typeof sectionViewInput>) {
  const { target = 'robot', reset, look, ...changes } = input;
  checkTarget(project, target);
  const previous = (!reset && views?.[target]) || defaultSectionView();
  const next: SectionView = { ...previous, ...changes, activeIndex: changes.activeIndex ?? Math.min(previous.activeIndex, (changes.planes ?? previous.planes).length - 1) };
  checkIndex(next.activeIndex, next);
  if (look !== undefined) {
    if (!next.enabled) throw new Error('Enable Section View before looking normal to a plane.');
    checkIndex(look, next);
  }
  return { target, next, look };
}
