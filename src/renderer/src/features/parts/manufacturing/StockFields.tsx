import { STOCK_FORM } from '@core/making';
import type { Stock, StockForm } from '@core/types';
import { NumberField } from '@/ui/NumberField';

const FORMS = Object.keys(STOCK_FORM) as StockForm[];

export function StockFields({ value, onChange }: { value?: Stock; onChange(value: Stock | undefined): void }) {
  return <fieldset className="cad-making-stock">
    <legend>Stock</legend>
    <label className="cad-making-field">
      <span>Form</span>
      <select className="input" value={value?.form ?? ''} onChange={(event) => {
        const form = event.target.value as StockForm | '';
        onChange(form ? { form, size: STOCK_FORM[form].size.map(() => 0) } : undefined);
      }}>
        <option value="">Stock not specified</option>
        {FORMS.map((form) => <option key={form} value={form}>{STOCK_FORM[form].label}</option>)}
      </select>
    </label>
    {value && <>
      <div className="cad-making-numbers">
        {STOCK_FORM[value.form].size.map((dimension, index) => <label className="cad-making-field" key={dimension}>
          <span>{dimension} (mm)</span>
          <NumberField min={0} step={0.1} value={value.size[index]} onCommit={(next) => {
            const size = value.size.map((amount, i) => i === index ? next : amount);
            onChange({ ...value, size });
          }} />
        </label>)}
      </div>
      <label className="cad-making-field"><span>Stock note</span><input className="input" value={value.note ?? ''} maxLength={80} onChange={(event) => onChange({ ...value, note: event.target.value || undefined })} /></label>
    </>}
  </fieldset>;
}
