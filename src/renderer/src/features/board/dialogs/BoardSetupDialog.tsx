import { Check, CircleDot, FlaskConical, Layers, Network, Ruler, ScanSearch, SlidersHorizontal } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { boardById, boardLayout, projectForBoard } from '@core/boards';
import { pcbPads } from '@core/pcb';
import { makeLookup } from '@core/project';
import type { Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { boardConfigurationCandidate, boardConfigurationChanges, boardConfigurationDraft, boardConfigurationError } from '../boardConfigurationDraft';
import { boardEditConflict } from '../boardEditSource';
import { PcbModal } from './PcbModal';
import { StackupSettings } from './StackupSettings';
import { RulesSettings } from './RulesSettings';
import { MountingHoles } from './MountingHoles';
import { EngineeringSettings } from './EngineeringSettings';
import { BoardDimensions } from './BoardDimensions';
import { NetClassSettings } from './NetClassSettings';
import { ScopedRulesSettings } from './ScopedRulesSettings';
import { validatePcbNetClassReferences } from '@core/pcbNetClasses';
import { PCB_UNITS } from '@core/pcbUnits';
import './boardSetup.css';

export type BoardSetupTab = 'board' | 'stackup' | 'rules' | 'netClasses' | 'scopedRules' | 'holes' | 'engineering';
interface Props { project: Project; boardId: string; initialTab?: BoardSetupTab; close(): void }
const pages = [
  { key: 'board', label: 'Board', detail: 'Outline & dimensions', title: 'Board dimensions', description: 'One rectangular outline for layout, 3D and manufacturing.', Icon: Ruler },
  { key: 'stackup', label: 'Layer stack', detail: 'Copper & dielectric', title: 'Layer stack', description: 'See the copper layers and dielectric thickness in your board.', Icon: Layers },
  { key: 'rules', label: 'Design rules', detail: 'Widths & clearances', title: 'Design rules', description: 'Board defaults for nets without an assigned net class.', Icon: SlidersHorizontal },
  { key: 'netClasses', label: 'Net classes', detail: 'Rules for actual nets', title: 'Net classes', description: 'Assign named width and clearance rules to actual nets on this board.', Icon: Network },
  { key: 'scopedRules', label: 'Scoped rules', detail: 'Nets, classes, layers, areas', title: 'Scoped rules', description: 'Rules that ask more of some nets, two net classes, some layers or an area — saved one by one.', Icon: ScanSearch },
  { key: 'holes', label: 'Mounting holes', detail: 'Mechanical interfaces', title: 'Mounting holes', description: 'Non-plated round holes measured from the board’s top-left origin.', Icon: CircleDot },
  { key: 'engineering', label: 'Engineering', detail: 'Declared limits', title: 'Engineering limits', description: 'Explicit assumptions and current budgets for this physical board.', Icon: FlaskConical },
] as const;

/** Form buffers are local; Apply sends just changed fields and their original resolved values. */
export function BoardSetupDialog({ project, boardId, initialTab = 'board', close }: Props) {
  const catalog = useApp((state) => state.catalog);
  const lookup = useMemo(() => makeLookup(project, (id) => catalog.find((def) => def.id === id)), [project, catalog]);
  const content = useRef<HTMLDivElement>(null);
  const [source] = useState(() => ({ projectId: project.id, boardId }));
  const [before] = useState(() => boardConfigurationDraft(boardLayout(project, boardId)));
  const [draft, setDraft] = useState(() => structuredClone(before));
  const [tab, setTab] = useState(initialTab), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const conflict = boardEditConflict(project, source);
  const pcb = !conflict ? boardLayout(project, boardId) : null;
  const current = !conflict ? projectForBoard(project, boardId) : null;
  const candidate = pcb ? boardConfigurationCandidate(pcb, before, draft) : null;
  const preview = current && candidate ? { ...current, pcb: { ...candidate, rules: { ...boardConfigurationDraft(pcb!).rules, ...candidate.rules } } } : null;
  let invalid = conflict ?? (pcb ? boardConfigurationError(pcb, before, draft) : null);
  if (!invalid && preview?.pcb.netClasses) { try { validatePcbNetClassReferences(preview.pcb.netClasses, preview.nets.map((net) => net.id)); } catch (cause) { invalid = (cause as Error).message; } }
  const changes = boardConfigurationChanges(before, draft);
  const carrierNets = pcb ? new Set(pcbPads(project, lookup, boardId).map((pad) => pad.netId)) : new Set<string>();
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
  const page = pages.find((page) => page.key === tab)!;
  return <PcbModal expanded title="Board setup" description={label + ' · ' + boardId} close={close}>
    <form className="pcb-setup-form" onSubmit={(event) => { event.preventDefault(); void apply(); }}>
      <div className="pcb-setup-unit-band"><span>Physical board</span><span className="pcb-setup-unit-context">One shared design</span><div className="pcb-setup-units"><span>Board units</span><div role="group" aria-label="Board units">{PCB_UNITS.map((units) => <button type="button" key={units} aria-pressed={draft.units === units} className={draft.units === units ? 'active' : ''} disabled={busy || !!conflict} onClick={() => setDraft({ ...draft, units })}>{units}</button>)}</div></div></div>
      <div className="pcb-setup-body"><nav className="pcb-setup-nav" aria-label="Board setup pages"><div className="pcb-setup-nav-label">Physical board</div>{pages.map(({ key, label, detail, Icon }) => <button type="button" key={key} disabled={busy} data-autofocus={tab === key || undefined} aria-current={tab === key ? 'page' : undefined} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); if (content.current) content.current.scrollTop = 0; }}><Icon size={18} /><span>{label}<small>{detail}</small></span></button>)}</nav>
      <div className="pcb-setup-content" ref={content} data-setup-page={tab}><div className="pcb-setup-page-title"><page.Icon size={25} /><div><h2>{page.title}</h2><p>{page.description}</p></div></div>
      <fieldset className="pcb-setup-fields" disabled={busy || !!conflict}>
        {tab === 'board' && <BoardDimensions draft={draft} identity={`${label} · ${boardId}`} change={(patch) => setDraft({ ...draft, ...patch })} />}
        {tab === 'stackup' && <StackupSettings draft={draft} change={(stackup) => setDraft({ ...draft, stackup })} />}
        {tab === 'rules' && <RulesSettings rules={draft.rules} units={draft.units} stackup={draft.stackup} change={(patch) => setDraft({ ...draft, rules: { ...draft.rules, ...patch } })} />}
        {tab === 'netClasses' && current && preview && <NetClassSettings current={current} draft={preview} units={draft.units} lookup={lookup} rules={preview.pcb.rules} value={preview.pcb.netClasses ?? null} change={(netClasses) => setDraft({ ...draft, netClasses })} />}
        {tab === 'scopedRules' && current && <ScopedRulesSettings project={project} board={current} boardId={boardId} units={draft.units} />}
        {tab === 'holes' && <div className="pcb-setup-card pcb-setup-table-scroll"><MountingHoles units={draft.units} holes={draft.holes} width={draft.width} height={draft.height} change={(holes) => setDraft({ ...draft, holes })} /></div>}
        {tab === 'engineering' && <div className="pcb-setup-card"><EngineeringSettings units={draft.units} profile={draft.engineering} nets={project.nets.filter((net) => carrierNets.has(net.id))} change={(engineering) => setDraft({ ...draft, engineering })} /></div>}
      </fieldset></div></div>
      {(invalid || error) && <div className="pcb-setup-error" role="alert">{invalid || error}</div>}
      <footer><small><Check size={14} />{changes ? 'Local draft · one undoable change' : 'No unsaved changes'}</small><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!changes || !!invalid || busy}>{busy ? 'Applying…' : 'Apply changes'}</button></footer>
    </form>
  </PcbModal>;
}
