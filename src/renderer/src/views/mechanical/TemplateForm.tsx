import { TEMPLATES, TEMPLATE_MATERIALS, type PartTemplate } from '@core/templates';
import { PROCESS_LABEL, type ManufacturingProcess } from '@core/types';
import { NumberField } from '../../components/common';

/** What the user has chosen for the part being designed. */
export interface Design {
  templateId: string;
  params: Record<string, number>;
  material: string;
  /** '' = the usual process for the material. */
  process: ManufacturingProcess | '';
  name: string;
}

interface TemplateFormProps {
  design: Design;
  template: PartTemplate;
  /** Id of the custom module being edited, if any. */
  editing: string | null;
  error: string | null;
  onChange(patch: Partial<Design>): void;
  onPickTemplate(id: string): void;
}

/** Template picker and the parameters of the chosen template. */
export function TemplateForm({ design, template, editing, error, onChange, onPickTemplate }: TemplateFormProps) {
  const usual = TEMPLATE_MATERIALS.find((m) => m.id === design.material)?.process ?? 'other';
  return (
    <>
      <div className="section">
        <div className="section-title">Part template</div>
        <div className="tpl-grid">
          {TEMPLATES.map((t) => (
            <button key={t.id} className={`tpl ${t.id === design.templateId ? 'active' : ''}`} title={t.description} onClick={() => onPickTemplate(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
        <p className="desc" style={{ margin: '10px 0 0' }}>
          {template.description}
        </p>
      </div>

      <div className="section">
        <div className="section-title">
          {editing ? 'Editing' : 'New part'}
          {editing && <span className="right mono muted">{editing}</span>}
        </div>
        <div className="param">
          <label>Name</label>
          <input className="input" style={{ gridColumn: '1 / -1' }} value={design.name} placeholder={template.name} spellCheck={false} onChange={(e) => onChange({ name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        </div>
        <div className="param">
          <label>Material</label>
          <select className="input" style={{ gridColumn: '1 / -1' }} value={design.material} onChange={(e) => onChange({ material: e.target.value })}>
            {TEMPLATE_MATERIALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="param">
          <label>Made by</label>
          <select className="input" style={{ gridColumn: '1 / -1' }} value={design.process} onChange={(e) => onChange({ process: e.target.value as ManufacturingProcess | '' })}>
            <option value="">{PROCESS_LABEL[usual]} (usual for this material)</option>
            {(Object.keys(PROCESS_LABEL) as ManufacturingProcess[]).map((p) => (
              <option key={p} value={p}>
                {PROCESS_LABEL[p]}
              </option>
            ))}
          </select>
        </div>
        <div style={{ height: 6 }} />
        {template.params.map((d) => (
          <div className="param" key={d.key}>
            <label title={`${d.min} … ${d.max}`}>{d.label}</label>
            <div className="unit">
              <NumberField
                value={design.params[d.key] ?? d.default}
                step={d.step ?? 1}
                min={d.min}
                max={d.max}
                onCommit={(v) => onChange({ params: { ...design.params, [d.key]: d.integer ? Math.round(v) : v } })}
              />
              {d.unit && <i>{d.unit}</i>}
            </div>
          </div>
        ))}
        {error && (
          <div className="small" style={{ color: 'var(--err)', marginTop: 6 }}>
            {error}
          </div>
        )}
      </div>
    </>
  );
}
