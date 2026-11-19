import { useId, useState } from 'react';
import { TEMPLATES, TEMPLATE_MATERIALS, type PartTemplate } from '@core/templates';
import { PROCESS_LABEL, type ManufacturingProcess } from '@core/types';
import { NumberField } from '@/ui/NumberField';
import { ProcessIcon } from './ProcessGraphic';
import { TemplateIcon } from './TemplateIcon';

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
  const fieldId = useId();
  const [shapesOpen, setShapesOpen] = useState(!editing);
  const usual = TEMPLATE_MATERIALS.find((m) => m.id === design.material)?.process ?? 'other';
  const process = design.process || usual;
  return (
    <>
      <details className="parts-form-section parts-shapes" open={shapesOpen} onToggle={(event) => setShapesOpen(event.currentTarget.open)}>
        <summary className="parts-form-title"><span>Starting shape</span><span>{template.name}</span></summary>
        <div className="parts-template-grid">
          {TEMPLATES.map((t) => (
            <button type="button" key={t.id} className={`parts-template ${t.id === design.templateId ? 'active' : ''}`} disabled={!!editing} aria-pressed={t.id === design.templateId} title={editing ? 'Start a new design to use another template' : t.description} onClick={() => { onPickTemplate(t.id); setShapesOpen(false); }}>
              <TemplateIcon templateId={t.id} /><span>{t.name}</span>
            </button>
          ))}
        </div>
        <p className="parts-form-description">{template.description}</p>
      </details>

      <section className="parts-form-section" aria-labelledby={`${fieldId}-identity`}>
        <h2 className="parts-form-title" id={`${fieldId}-identity`}>Part identity</h2>
        <div className="parts-field">
          <label htmlFor={`${fieldId}-name`}>Name</label>
          <input id={`${fieldId}-name`} className="input" value={design.name} placeholder={template.name} spellCheck={false} onChange={(e) => onChange({ name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        </div>
        <div className="parts-field">
          <label htmlFor={`${fieldId}-material`}>Material</label>
          <select id={`${fieldId}-material`} className="input" value={design.material} onChange={(e) => onChange({ material: e.target.value })}>
            {TEMPLATE_MATERIALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="parts-form-section" aria-labelledby={`${fieldId}-process`}>
        <h2 className="parts-form-title" id={`${fieldId}-process`}>How it is made</h2>
        <div className="parts-process-picker" role="group" aria-labelledby={`${fieldId}-process`}>
          {(Object.keys(PROCESS_LABEL) as ManufacturingProcess[]).map((p) => (
            <button type="button" key={p} className={`parts-process-choice ${process === p ? 'active' : ''}`} data-process={p} aria-pressed={process === p} onClick={() => onChange({ process: p })}>
              <ProcessIcon process={p} size={23} /><span>{PROCESS_LABEL[p]}</span>
            </button>
          ))}
        </div>
        <div className="parts-process-default">
          {design.process === '' ? <span>Material default · {PROCESS_LABEL[usual]}</span> : (
            <button type="button" className="parts-text-button" onClick={() => onChange({ process: '' })}>Use material default · {PROCESS_LABEL[usual]}</button>
          )}
        </div>
      </section>

      <section className="parts-form-section" aria-labelledby={`${fieldId}-dimensions`}>
        <h2 className="parts-form-title" id={`${fieldId}-dimensions`}>Dimensions</h2>
        <div className="parts-dimensions">
          {template.params.map((d) => (
            <label className="parts-dimension" key={d.key} title={`${d.min} … ${d.max}${d.unit ? ` ${d.unit}` : ''}`}>
              <span>{d.label}</span>
              <span className="unit">
                <NumberField
                  value={design.params[d.key] ?? d.default}
                  step={d.step ?? 1}
                  min={d.min}
                  max={d.max}
                  onCommit={(v) => onChange({ params: { ...design.params, [d.key]: d.integer ? Math.round(v) : v } })}
                />
                {d.unit && <i>{d.unit}</i>}
              </span>
            </label>
            ))}
        </div>
        {error && <p className="parts-form-error" role="alert">{error}</p>}
      </section>
    </>
  );
}
