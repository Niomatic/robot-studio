import { Box, FileUp, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PROCESS_LABEL, type ManufacturingProcess, type ModuleDef } from '@core/types';
import { request, useApp } from '@/state/store';
import { CustomParts } from './CustomParts';
import { PartSummary } from './PartSummary';
import { ProcessGraphic } from './ProcessGraphic';
import { filterParts, partEntries, type ProcessFilter } from './partsModel';

const PROCESS_HINT: Record<ManufacturingProcess, string> = {
  '3d-print': 'Built layer by layer', cnc: 'Machined from solid stock',
  'laser-cut': 'Profiles cut from flat sheet', 'sheet-metal': 'Cut, bent and formed',
  pcb: 'Fabricated as a circuit board', other: 'A process defined for this part',
};
const MAIN_PROCESSES: ManufacturingProcess[] = ['3d-print', 'cnc', 'laser-cut', 'sheet-metal'];

/** Browse actual project definitions first; selecting one never edits the robot. */
export function PartsLibrary({ initialId, onNew, onEdit }: { initialId: string | null; onNew(): void; onEdit(module: ModuleDef): void }) {
  const project = useApp((s) => s.project)!;
  const desktop = useApp((s) => s.info?.desktop);
  const [selectedId, setSelectedId] = useState(initialId);
  const [query, setQuery] = useState('');
  const [process, setProcess] = useState<ProcessFilter>('all');
  const entries = useMemo(() => partEntries(project), [project]);
  const shown = useMemo(() => filterParts(entries, query, process), [entries, query, process]);
  const selected = shown.find((e) => e.module.id === selectedId) ?? shown[0];
  const count = (p: ManufacturingProcess) => entries.filter((e) => e.module.manufacturing?.process === p).length;
  const reset = () => { setProcess('all'); setQuery(''); };
  const pick = (id: string) => {
    setSelectedId(id);
    if (window.matchMedia('(max-width: 700px)').matches) window.requestAnimationFrame(() => {
      document.querySelector('.parts-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
  const importStep = async () => {
    const focus = useApp.getState().focusAssembly;
    const r = await request<{ moduleId?: string }>('solid.importStep', { ...(focus ? { assemblyId: focus } : {}) });
    if (r?.moduleId) { reset(); setSelectedId(r.moduleId); }
  };

  return <div className="parts-layout">
    <section className="parts-library" aria-label="Project parts">
      <header className="parts-heading">
        <div><div className="parts-eyebrow">Mechanical design</div><h1>Parts</h1><p>Designs made for this robot.</p></div>
        <div className="parts-tools">
          <button className="btn" disabled={!desktop} title={desktop ? 'Bring a STEP model into this project' : 'Importing a file needs the desktop window'} onClick={() => void importStep()}><FileUp size={14} /> Import STEP</button>
          <button className="btn primary" onClick={onNew}><Plus size={14} /> New design</button>
        </div>
      </header>
      <div className="parts-section-heading"><span>How they are made</span><button className="parts-text-button" aria-pressed={process === 'all'} onClick={() => setProcess('all')}>All processes · {entries.length}</button></div>
      <div className="parts-processes" aria-label="Filter by manufacturing process">
        {MAIN_PROCESSES.map((p) => <button key={p} data-process={p} className="parts-process" aria-pressed={process === p} onClick={() => setProcess(process === p ? 'all' : p)}>
          <span className="parts-process-count">{count(p)} {count(p) === 1 ? 'design' : 'designs'}</span><ProcessGraphic process={p} />
          <strong>{PROCESS_LABEL[p]}</strong><small>{PROCESS_HINT[p]}</small>
        </button>)}
      </div>
      {(count('pcb') > 0 || count('other') > 0 || entries.some((e) => !e.module.manufacturing)) && <div className="parts-extra-filters">
        {(['pcb', 'other'] as const).filter((p) => count(p) > 0).map((p) => <button key={p} className="parts-text-button" aria-pressed={process === p} onClick={() => setProcess(process === p ? 'all' : p)}>{PROCESS_LABEL[p]} <span>{count(p)}</span></button>)}
        {entries.some((e) => !e.module.manufacturing) && <button className="parts-text-button" aria-pressed={process === 'unassigned'} onClick={() => setProcess(process === 'unassigned' ? 'all' : 'unassigned')}>Process not set</button>}
      </div>}
      <div className="parts-list-heading">
        <div><h2>Custom designs <span>{shown.length}</span></h2><p>{entries.reduce((n, e) => n + e.quantity, 0)} instances in {project.name}</p></div>
        <label className="parts-search"><Search size={14} /><input type="search" aria-label="Search parts" placeholder="Find a part or material…" value={query} onChange={(e) => setQuery(e.target.value)} />{query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={12} /></button>}</label>
      </div>
      <CustomParts entries={shown} selectedId={selected?.module.id ?? null} onSelect={pick} />
      {!shown.length && <div className="parts-empty"><Box size={32} /><h2>{entries.length ? 'No matching designs' : 'A place for the parts you make'}</h2><p>{entries.length ? 'Try another process, name or material.' : 'Start from a shape, choose a material and see your part in 3D.'}</p><button className="btn" onClick={entries.length ? reset : onNew}>{entries.length ? 'Show all designs' : 'Create your first design'}</button></div>}
      <p className="parts-library-foot">Purchased parts? Add them from <button className="parts-text-button" onClick={() => { useApp.getState().setWorkspace('assembly'); useApp.getState().setAddDialog('part'); }}>Robot → Add</button>.</p>
    </section>
    {selected ? <PartSummary key={selected.module.id} entry={selected} onEdit={onEdit} /> : <aside className="parts-summary parts-summary-empty"><Box size={32} /><p>Select a design to see its shape and how it is made.</p></aside>}
  </div>;
}
