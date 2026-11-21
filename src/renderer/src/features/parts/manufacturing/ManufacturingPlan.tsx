import { useId } from 'react';
import { manufacturingProcesses, outlineUnavailable } from '@core/makingProcesses';
import { TEMPLATE_MATERIALS } from '@core/templates';
import { PROCESS_LABEL, type Manufacturing, type ManufacturingProcess } from '@core/types';
import { OperationRoute } from './OperationRoute';
import { StockFields } from './StockFields';
import './manufacturing.css';

const PROCESSES = (Object.keys(PROCESS_LABEL) as ManufacturingProcess[]).filter((process) => process !== 'pcb');

export function ManufacturingPlan({ value, onChange, materialInTemplate }: {
  value?: Manufacturing;
  onChange(value: Manufacturing | undefined): void;
  materialInTemplate?: boolean;
}) {
  const materials = useId();
  const processes = manufacturingProcesses(value);
  const outline = outlineUnavailable(value);
  const chooseProcess = (process: ManufacturingProcess | '') => {
    if (!process) return onChange(undefined);
    const { print, ...present } = value ?? {};
    onChange({ ...present, process, ...(process === '3d-print' && print ? { print } : {}) });
  };

  return <section className="cad-making" aria-label="Manufacturing plan">
    <label className="cad-making-field">
      <span>Primary process</span>
      <select className="input" value={value?.process ?? ''} onChange={(event) => chooseProcess(event.target.value as ManufacturingProcess | '')}>
        <option value="" disabled={materialInTemplate}>Choose a process</option>
        {(value?.process === 'pcb' ? [...PROCESSES, 'pcb' as const] : PROCESSES).map((process) => <option key={process} value={process}>{PROCESS_LABEL[process]}</option>)}
      </select>
    </label>
    {value && <>
      {materialInTemplate ? <p className="cad-making-message">Material · {value.material || 'Choose in Starting shape'}</p> : <label className="cad-making-field">
        <span>Material grade</span>
        <input className="input" list={materials} value={value.material ?? ''} maxLength={60} onChange={(event) => onChange({ ...value, material: event.target.value || undefined })} />
        <datalist id={materials}>{TEMPLATE_MATERIALS.map(({ name }) => <option key={name} value={name} />)}</datalist>
      </label>}
      {value.process !== 'pcb' && <>
        {(value.stock || processes.some((process) => process !== '3d-print')) && <StockFields value={value.stock} onChange={(stock) => onChange({ ...value, stock })} />}
        <OperationRoute process={value.process} steps={value.steps ?? []} onChange={(steps) => onChange({ ...value, steps })} />
        <label className="cad-making-field">
          <span>Notes for the maker</span>
          <textarea className="input" rows={2} value={value.note ?? ''} onChange={(event) => onChange({ ...value, note: event.target.value || undefined })} />
        </label>
        {outline && <p className="cad-making-message">{outline}</p>}
      </>}
    </>}
  </section>;
}
