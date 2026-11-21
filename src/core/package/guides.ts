import { standardMakingGuide } from '../makingGuides';
import { SCHEMATIC_IMAGE_EXTENSION, schematicImageBytes } from '../schematicAppearanceImage';
import type { ModuleDef } from '../types';
import { fileName, toJson, type PackageEntry } from './format';

export function packModuleGuides(
  module: Omit<ModuleDef, 'source'>,
  usedFolders: Set<string>,
  add: (entry: PackageEntry, text?: string) => string,
  binaries: Record<string, Uint8Array>,
): unknown {
  const made = module.manufacturing;
  if (!made?.steps?.some((step) => step.guide)) return module;

  const base = fileName(module.id);
  let folder = base;
  for (let suffix = 2; usedFolders.has(folder.toLowerCase()); suffix++) folder = `${base}-${suffix}`;
  usedFolders.add(folder.toLowerCase());

  const steps = made.steps.map(({ guide, ...step }, index) => {
    if (!guide) return step;
    const path = `guides/${folder}/step-${index + 1}`;
    const details = guide.details?.map((detail) => ({
      ...detail,
      images: detail.images?.map(({ dataUrl, ...image }, i) => {
        const { type, bytes } = schematicImageBytes(dataUrl);
        const picture = add({
          path: `${path}/images/phase-${detail.phase}-${i + 1}.${SCHEMATIC_IMAGE_EXTENSION[type]}`,
          holds: 'image', kind: 'guide-image', title: image.alt, id: module.id,
        });
        binaries[picture] = bytes;
        return { ...image, image: picture };
      }),
    }));
    const title = guide.kind === 'custom' ? guide.title : standardMakingGuide(guide.id)?.title ?? guide.id;
    const guideFile = add({
      path: `${path}/guide.json`, holds: 'guide', kind: 'guide', title, summary: module.name, id: module.id,
    }, toJson({ ...guide, details }));
    return { ...step, guideFile };
  });
  return { ...module, manufacturing: { ...made, steps } };
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Rejoin a module's route with its guide and picture files, keeping legacy inline guides intact. */
export function unpackModuleGuides(module: unknown, guides: Map<string, Record<string, unknown>>, pictures: Map<string, string>): void {
  if (!isObject(module) || !isObject(module.manufacturing) || !Array.isArray(module.manufacturing.steps)) return;
  for (const step of module.manufacturing.steps) {
    if (!isObject(step) || step.guideFile === undefined) continue;
    const file = typeof step.guideFile === 'string' ? step.guideFile : '';
    const guide = guides.get(file);
    if (!guide) throw new Error(`A manufacturing step names guide "${String(step.guideFile)}", which is not listed in the project package.`);
    if (step.guide !== undefined) throw new Error(`A manufacturing step names both an inline guide and "${file}".`);
    const details = Array.isArray(guide.details) ? guide.details.map((detail: unknown) => {
      if (!isObject(detail) || !Array.isArray(detail.images)) return detail;
      return { ...detail, images: detail.images.map((picture: unknown) => {
        if (!isObject(picture) || picture.image === undefined) return picture;
        const { image, ...rest } = picture;
        const dataUrl = typeof image === 'string' ? pictures.get(image) : undefined;
        if (!dataUrl) throw new Error(`Guide "${file}" names a picture "${String(image)}", which is not listed in the project package.`);
        return { ...rest, dataUrl };
      }) };
    }) : guide.details;
    step.guide = { ...guide, ...(details === undefined ? {} : { details }) };
    delete step.guideFile;
  }
}
