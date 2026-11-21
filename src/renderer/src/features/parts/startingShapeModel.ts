import { TEMPLATES, TEMPLATE_FAMILY_LABEL, type TemplateFamily } from '@core/templates';

export type ShapeFilter = TemplateFamily | 'all';

export function findStartingShapes(query: string, family: ShapeFilter) {
  const words = query.toLowerCase().trim().split(/\s+/);
  return TEMPLATES.filter((template) => {
    if (family !== 'all' && template.family !== family) return false;
    const searchable = `${template.id} ${template.name} ${template.description} ${TEMPLATE_FAMILY_LABEL[template.family]}`.toLowerCase();
    return words.every((word) => searchable.includes(word));
  });
}
