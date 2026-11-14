import { useState } from 'react';
import { boardById, boardLayout } from '@core/boards';
import { pcbPads } from '@core/pcb';
import { makeLookup } from '@core/project';
import type { Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { boardConfigurationChanges, boardConfigurationDraft, boardConfigurationError } from '../boardConfigurationDraft';
import { boardEditConflict } from '../boardEditSource';
import { PcbModal } from './PcbModal';
import { StackupSettings } from './StackupSettings';
import { RulesSettings } from './RulesSettings';
import { MountingHoles } from './MountingHoles';
import { EngineeringSettings } from './EngineeringSettings';

export type BoardSetupTab = 'board' | 'stackup' | 'rules' | 'holes' | 'engineering';
interface Props { project: Project; boardId: string; initialTab?: BoardSetupTab; close(): void }

/** Form buffers are local; Apply sends just changed fields and their original resolved values. */
export function BoardSetupDialog({ project, boardId, initialTab = 'board', close }: Props) {
  const catalog = useApp((state) => state.catalog);
  const [source] = useState(() => ({ projectId: project.id, boardId }));
  const [before] = useState(() => boardConfigurationDraft(boardLayout(project, boardId)));
  const [draft, setDraft] = useState(() => structuredClone(before));
  const [tab, setTab] = useState(initialTab), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const conflict = boardEditConflict(project, source);
  const pcb = !conflict ? boardLayout(project, boardId) : null;
  const invalid = conflict ?? (pcb ? boardConfigurationError(pcb, before, draft) : null);
  const changes = boardConfigurationChanges(before, draft);
  const carrierNets = pcb ? new Set(pcbPads(project, makeLookup(project, (id) => catalog.find((def) => def.id === id)), boardId).map((pad) => pad.netId)) : new Set<string>();
  const apply = async () => {
    if (!changes || invalid || busy) return;
    const stale = boardEditConflict(useApp.getState().project, source);
    if (stale) { setError(stale); return; }
    setBusy(true); setError('');
    const result = await dispatch({ type: 'pcb.configure', ...source, ...changes });
    setBusy(false);
    if (result && useApp.getState().project?.id === source.projectId) close();
    else if (!result) setError('Settings were not applied. Review the error message; reopen this dialog if the same fields changed elsewhere.');
  };
  const label = !conflict ? boardById(project, boardId).name : boardId;
  return <PcbModal title="Board setup" description={label + ' · ' + boardId} close={close}>
    <div className="pcb-dialog-tabs">{(['board', 'stackup', 'rules', 'holes', 'engineering'] as const).map((key) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{({ board: 'Board', stackup: 'Stackup', rules: 'Design rules', holes: 'Mounting holes', engineering: 'Engineering' })[key]}</button>)}</div>
    <form onSubmit={(event) => { event.preventDefault(); void apply(); }}>
      <div className="pcb-dialog-body">
        {tab === 'board' && <><div className="pcb-fields"><label className="pcb-field"><span>Width · mm</span><input data-autofocus type="number" min={5} max={1000} step={.5} value={Number.isFinite(draft.width) ? draft.width : ''} onChange={(e) => setDraft({ ...draft, width: e.target.valueAsNumber })} /></label><label className="pcb-field"><span>Height · mm</span><input type="number" min={5} max={1000} step={.5} value={Number.isFinite(draft.height) ? draft.height : ''} onChange={(e) => setDraft({ ...draft, height: e.target.valueAsNumber })} /></label><label className="pcb-field"><span>Total thickness · mm</span><input type="number" min={.4} max={6} step={.1} value={Number.isFinite(draft.stackup.thickness) ? draft.stackup.thickness : ''} onChange={(e) => setDraft({ ...draft, stackup: { ...draft.stackup, thickness: e.target.valueAsNumber } })} /></label><div className="pcb-field"><span>Board identity</span><div className="pcb-readonly">{label} · {boardId}</div></div></div><p className="pcb-note">The 2D layout, 3D review and exports share these dimensions and mounting holes. Schematic pages inside this board share one physical PCB. Rename the board from its navigation menu.</p></>}
        {tab === 'stackup' && <StackupSettings draft={draft} change={(patch) => setDraft({ ...draft, stackup: { ...draft.stackup, ...patch } })} />}
        {tab === 'rules' && <RulesSettings rules={draft.rules} change={(patch) => setDraft({ ...draft, rules: { ...draft.rules, ...patch } })} />}
        {tab === 'holes' && <MountingHoles holes={draft.holes} width={draft.width} height={draft.height} change={(holes) => setDraft({ ...draft, holes })} />}
        {tab === 'engineering' && <EngineeringSettings profile={draft.engineering} nets={project.nets.filter((net) => carrierNets.has(net.id))} change={(engineering) => setDraft({ ...draft, engineering })} />}
        {(invalid || error) && <p className="pcb-form-error" role="alert">{invalid || error}</p>}
      </div><footer><small>One undoable change · unrelated settings are preserved</small><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!changes || !!invalid || busy}>{busy ? 'Applying…' : 'Apply changes'}</button></footer>
    </form>
  </PcbModal>;
}
