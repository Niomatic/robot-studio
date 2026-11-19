import { buildTemplateModule } from '@core/templates';
import type { ModuleDef } from '@core/types';

/** Replace template-owned geometry without dropping the robot-specific definition. */
export function mergeTemplateDraft(current: ModuleDef | undefined, generated: ModuleDef): ModuleDef {
  if (!current) return generated;
  const previous = current.parametric ? buildTemplateModule({ template: current.parametric.template, params: current.parametric.params, material: current.parametric.material, name: current.name }) : undefined;
  const templatePorts = new Set(previous?.ports?.map((port) => port.id));
  const templateTags = new Set(previous?.tags);
  const addedPorts = (current.ports ?? []).filter((port) => !templatePorts.has(port.id));
  const collision = addedPorts.find((port) => generated.ports?.some((generatedPort) => generatedPort.id === port.id));
  if (collision) throw new Error(`The new dimensions create a mounting point named "${collision.id}", already used by a custom mounting point. Ask your agent to rename that custom point first.`);
  return {
    ...current,
    name: generated.name,
    geometry: generated.geometry,
    solid: generated.solid,
    parametric: generated.parametric,
    mass_g: generated.mass_g,
    specs: { ...current.specs, ...generated.specs },
    tags: [...new Set([...(generated.tags ?? []), ...(current.tags ?? []).filter((tag) => !templateTags.has(tag))])],
    ports: [...(generated.ports ?? []), ...addedPorts],
    manufacturing: { ...current.manufacturing, ...generated.manufacturing! },
  };
}

/** Cached kernel measurements do not make an otherwise unchanged draft stale. */
export function designSourceKey(module: ModuleDef): string {
  if (!module.solid) return JSON.stringify(module);
  const { derived: _derived, ...solid } = module.solid;
  return JSON.stringify({ ...module, solid });
}

export function uniqueDesignId(base: string, modules: ModuleDef[]): string {
  const used = new Set(modules.map((module) => module.id));
  let id = base.slice(0, 80);
  for (let n = 2; used.has(id); n++) {
    const suffix = `-${n}`;
    id = base.slice(0, 80 - suffix.length) + suffix;
  }
  return id;
}
