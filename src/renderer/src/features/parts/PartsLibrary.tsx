import { Box, FileUp, FolderPlus, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { assemblyPath } from '@core/assembly';
import { manufacturingProcesses } from '@core/makingProcesses';
import { PROCESS_LABEL, type ManufacturingProcess } from '@core/types';
import { showPartsInRobot } from '@/features/robot/fromParts';
import { request, useApp } from '@/state/store';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { AssemblyCatalog } from './AssemblyCatalog';
import { AssemblyCategory } from './AssemblyCategory';
import { AssemblySummary } from './AssemblySummary';
import { assemblyTree } from './assemblyCatalogModel';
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
export function PartsLibrary({ initialId, onNew }: { initialId: string | null; onNew(): void }) {
  const project = useApp((s) => s.project)!;
  const desktop = useApp((s) => s.info?.desktop);
  const [selectedId, setSelectedId] = useState(initialId);
  const [assemblySelection, setAssemblySelection] = useState<{ id: string; query: string } | null>(null);
  const [collapsed, setCollapsed] = useState(() => new Set<string>());
  const [query, setQuery] = useState('');
  const [process, setProcess] = useState<ProcessFilter | 'assembly'>('all');
  const browsingAssemblies = process === 'assembly';
  const entries = useMemo(() => partEntries(project), [project]);
  const shown = useMemo(() => process === 'assembly' ? [] : filterParts(entries, query, process), [entries, query, process]);
  const selected = shown.find((e) => e.module.id === selectedId) ?? shown[0];
  const assemblies = useMemo(() => browsingAssemblies ? assemblyTree(project.assemblies, query) : null, [browsingAssemblies, project.assemblies, query]);
  const selectedAssembly = (assemblySelection?.query === query ? assemblies?.visible.get(assemblySelection.id) : undefined)
    ?? assemblies?.matching.find(({ id }) => id === assemblySelection?.id)
    ?? assemblies?.matching[0];
  const toggleBranch = (id: string) => setCollapsed((previous) => {
    const next = new Set(previous);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const selectAssembly = (id: string, selectionQuery: string) => {
    if (collapsed.size) {
      const parentId = project.assemblies.find((assembly) => assembly.id === id)?.parentId;
      const parents = assemblyPath(project, parentId);
      setCollapsed((previous) => {
        const next = new Set(previous);
        for (const parent of parents) next.delete(parent.id);
        return next;
      });
    }
    setAssemblySelection({ id, query: selectionQuery });
  };
  const count = (p: ManufacturingProcess) => entries.filter((e) => manufacturingProcesses(e.module.manufacturing).includes(p)).length;
  const reset = () => { setProcess('all'); setQuery(''); };
  const chooseCategory = (category: ProcessFilter | 'assembly') => {
    if (category === 'assembly' || browsingAssemblies) setQuery('');
    setProcess(process === category ? 'all' : category);
  };
  const scrollToSummary = () => {
    if (window.matchMedia('(max-width: 700px)').matches) window.requestAnimationFrame(() => {
      document.querySelector('.parts-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
  const edit = (id: string) => {
    const state = useApp.getState();
    const board = state.project?.customModules.find((module) => module.id === id)?.board;
    if (board) state.openPcb(board.id);
    else state.openWindow({ design: id });
  };
  const importStep = async () => {
    const focus = useApp.getState().focusAssembly;
    const r = await request<{ moduleId?: string }>('solid.importStep', { ...(focus ? { assemblyId: focus } : {}) });
    if (r?.moduleId) { reset(); setSelectedId(r.moduleId); }
  };

  return <><div className="parts-layout workspace-dock-scroll">
    <section className="parts-library workspace-dock-scroll" aria-label="Project parts">
      <header className="parts-heading">
        <div className="parts-eyebrow">Mechanical design</div><h1>Parts</h1><p>Designs and assemblies in this robot.</p>
      </header>
      <div className="parts-section-heading"><span>Browse by category</span><button className="parts-text-button" aria-pressed={process === 'all'} onClick={() => chooseCategory('all')}>All designs · {entries.length}</button></div>
      <div className="parts-processes" aria-label="Categories">
        {MAIN_PROCESSES.map((p) => <button key={p} data-process={p} className="parts-process" aria-pressed={process === p} onClick={() => chooseCategory(p)}>
          <span className="parts-process-count">{count(p)} {count(p) === 1 ? 'design' : 'designs'}</span><ProcessGraphic process={p} />
          <strong>{PROCESS_LABEL[p]}</strong><small>{PROCESS_HINT[p]}</small>
        </button>)}
        <AssemblyCategory count={project.assemblies.length} selected={browsingAssemblies} onClick={() => chooseCategory('assembly')} />
      </div>
      {(count('pcb') > 0 || count('other') > 0 || entries.some((e) => !e.module.manufacturing)) && <div className="parts-extra-filters">
        {(['pcb', 'other'] as const).filter((p) => count(p) > 0).map((p) => <button key={p} className="parts-text-button" aria-pressed={process === p} onClick={() => chooseCategory(p)}>{PROCESS_LABEL[p]} <span>{count(p)}</span></button>)}
        {entries.some((e) => !e.module.manufacturing) && <button className="parts-text-button" aria-pressed={process === 'unassigned'} onClick={() => chooseCategory('unassigned')}>Process not set</button>}
      </div>}
      <div className="parts-list-heading">
        {assemblies ? <h2>Assemblies <span>{assemblies.matching.length}</span></h2> : <div><h2>Custom designs <span>{shown.length}</span></h2><p>{entries.reduce((n, e) => n + e.quantity, 0)} instances in {project.name}</p></div>}
        <label className="parts-search"><Search size={14} /><input type="search" aria-label={browsingAssemblies ? 'Search assemblies' : 'Search parts'} placeholder={browsingAssemblies ? 'Find an assembly…' : 'Find a part or material…'} value={query} onChange={(e) => setQuery(e.target.value)} />{query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={12} /></button>}</label>
      </div>
      {assemblies ? <AssemblyCatalog branches={assemblies.branches} selectedId={selectedAssembly?.id} collapsed={collapsed} searching={!!query.trim()} onToggle={toggleBranch} onSelect={(id) => { selectAssembly(id, query); scrollToSummary(); }} /> : <>
        <CustomParts entries={shown} selectedId={selected?.module.id ?? null} onSelect={(id) => { setSelectedId(id); scrollToSummary(); }} onEdit={edit} />
        {!shown.length && <div className="parts-empty"><Box size={32} /><h2>{entries.length ? 'No matching designs' : 'A place for the parts you make'}</h2><p>{entries.length ? 'Try another process, name or material.' : 'Start from a shape, choose a material and see your part in 3D.'}</p><button className="btn" onClick={entries.length ? reset : onNew}>{entries.length ? 'Show all designs' : 'Create your first design'}</button></div>}
        <p className="parts-library-foot">Purchased parts? Add them from <button className="parts-text-button" onClick={() => { useApp.getState().setWorkspace('assembly'); useApp.getState().setAddDialog('part'); }}>Robot → Add</button>.</p>
      </>}
    </section>
    {browsingAssemblies ? <AssemblySummary assembly={selectedAssembly} onSelect={(id) => { setQuery(''); selectAssembly(id, ''); }} onShow={showPartsInRobot} /> :
      selected ? <PartSummary key={selected.module.id} entry={selected} onEdit={edit} /> : <aside className="parts-summary parts-summary-empty"><Box size={32} /><p>Select a design to see its shape and how it is made.</p></aside>}
  </div>
    <WorkspaceDock label="Parts tools">
      {browsingAssemblies ? (
        <button className="tool" type="button" onClick={() => useApp.getState().setAddDialog('assembly')}><FolderPlus size={15} /> New assembly</button>
      ) : <>
        <button className="tool" type="button" onClick={onNew}><Plus size={15} /> New part</button>
        <button className="tool" type="button" disabled={!desktop} title={desktop ? 'Bring a STEP model into this project' : 'Importing a file needs the desktop window'} onClick={() => void importStep()}><FileUp size={15} /> Import STEP</button>
      </>}
    </WorkspaceDock>
  </>;
}
