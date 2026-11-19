import { useState } from 'react';
import { TEMPLATE_MATERIALS, buildTemplateModule, getTemplate } from '@core/templates';
import type { ModuleDef } from '@core/types';
import { Block } from '@/features/details/blocks';
import { request, useApp } from '@/state/store';
import { NumberField } from '@/ui/NumberField';

/** What a feature of a solid is called in a list a person reads. */
const FEATURE: Record<string, string> = {
  box: 'Box',
  cylinder: 'Cylinder',
  sphere: 'Ball',
  extrude: 'Sketch pulled out',
  revolve: 'Sketch turned round',
  hole: 'Hole',
  fillet: 'Rounded edges',
  chamfer: 'Bevelled edges',
  shell: 'Hollowed out',
  translate: 'Moved',
  rotate: 'Turned',
  step: 'Imported model',
  body: 'Sub-body',
};

/**
 * The shape of a made part, in the window that edits it by itself (brief 175). A part made from a template is
 * its dimensions: a number typed over is the new design at once — every part made from it follows, and Undo takes
 * it back. A part an agent designed as a list of features shows that list; a person does not edit it here.
 */
export function PartDesign({ def }: { def: ModuleDef }) {
  const users = useApp((s) => s.project!.parts.filter((p) => p.moduleId === def.id).length);
  const [busy, setBusy] = useState(false);
  const from = def.parametric;

  if (!from) {
    const features = def.solid?.features ?? [];
    return (
      <Block title="Shape" right={features.length ? `${features.length} features` : undefined}>
        {features.length ? (
          <ol className="pe-features">
            {features.map((feature, i) => (
              <li key={i}>
                <span>{FEATURE[feature.op] ?? feature.op}</span>
                {'mode' in feature && feature.mode && feature.mode !== 'add' && <i>{feature.mode === 'cut' ? 'cut away' : 'what is shared'}</i>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="dt-note">Drawn from simple shapes, not built as a solid.</p>
        )}
        <p className="dt-note">This shape was designed feature by feature: ask your agent to change it. Its material, how it is made and its mounting points are edited in the tabs beside this one.</p>
      </Block>
    );
  }

  const template = getTemplate(from.template);
  const material = TEMPLATE_MATERIALS.find((m) => m.id === (from.material ?? 'aluminium'));
  /** The same design with one dimension changed, stored as this part's design. What the robot added to it — its own mounting points — stays. */
  const set = async (key: string, value: number) => {
    setBusy(true);
    try {
      const design = { template: from.template, material: from.material, process: def.manufacturing?.process, name: def.name, id: def.id };
      const before = buildTemplateModule({ ...design, params: from.params });
      const next = buildTemplateModule({ ...design, params: { ...from.params, [key]: value } });
      const own = (def.ports ?? []).filter((port) => !before.ports?.some((p) => p.id === port.id));
      const stored = await request<{ usedBy?: string[] }>('solid.define', { module: { ...next, ports: [...(next.ports ?? []), ...own.filter((port) => !next.ports?.some((p) => p.id === port.id))] }, place: false });
      if (stored) useApp.getState().toast('info', `${def.name} updated${users > 1 ? ` · ${users} parts follow` : ''}.`);
    } catch (e) {
      useApp.getState().toast('error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Block title="Dimensions" right={template.name}>
      <p className="dt-note pe-lead">{template.description}</p>
      <div className={`pe-dims ${busy ? 'busy' : ''}`}>
        {template.params.map((d) => (
          <label key={d.key} title={`${d.min} … ${d.max}${d.unit ? ` ${d.unit}` : ''}`}>
            <span>{d.label}</span>
            <span className="unit">
              <NumberField value={from.params[d.key] ?? d.default} step={d.step ?? 1} min={d.min} max={d.max} disabled={busy} onCommit={(v) => void set(d.key, d.integer ? Math.round(v) : v)} />
              {d.unit && <i>{d.unit}</i>}
            </span>
          </label>
        ))}
      </div>
      <p className="dt-note">
        A number typed over is the new design at once{users > 1 ? `: all ${users} parts made from it follow` : ''}. Undo takes it back.{material ? ` Material: ${material.name}.` : ''}
      </p>
    </Block>
  );
}
