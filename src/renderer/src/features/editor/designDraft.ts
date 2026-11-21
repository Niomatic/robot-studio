import { normalizeManufacturing } from '@core/making';
import { normalizeFeatures } from '@core/solid';
import { buildTemplateModule } from '@core/templates';
import type { Manufacturing, ModuleDef } from '@core/types';
import { mergeTemplateDraft } from '@/features/parts/partsDraft';
import type { Design } from '@/features/parts/TemplateForm';

export const BLANK_PART: ModuleDef = {
  id: 'custom.new-part', name: 'New part', domain: 'mechanical', category: 'custom',
  tags: ['custom'], specs: {}, geometry: { primitives: [] }, refPrefix: 'P', source: 'project',
};

export type DesignDraft = { source: ModuleDef; making?: { value: Manufacturing | undefined } } & (
  { module: ModuleDef } | { template: Design; basis?: ModuleDef }
);

export function templateDimensions(def: ModuleDef): Design | null {
  const params = def.parametric;
  return params ? { templateId: params.template, params: params.params, material: params.material ?? 'aluminium', process: def.manufacturing?.process ?? '', name: def.name } : null;
}

export function buildDraft(source: ModuleDef, draft: DesignDraft | null): ModuleDef {
  if (!draft) return source;
  if ('module' in draft) {
    if (draft.module.solid?.features.length) normalizeFeatures(draft.module.solid.features);
    return draft.module;
  }
  const template = draft.template;
  const generated = buildTemplateModule({ id: source.id, template: template.templateId, params: template.params, name: template.name, material: template.material, process: template.process || undefined });
  return mergeTemplateDraft(draft.basis, generated);
}

export function validateMaking(making: Manufacturing | undefined): string | null {
  try {
    if (making) normalizeManufacturing(making);
    return null;
  } catch (error) { return (error as Error).message; }
}

export function designId(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `custom.${slug || 'part'}`;
}
