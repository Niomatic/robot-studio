import { useState } from 'react';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { PcbDifferentialPair, PcbRoutingRules } from '@core/pcbRoutingRules';
import type { PcbViewSettings } from '@core/pcbView';
import type { Project } from '@core/types';
import { dispatch } from '@/state/store';
import { pcbUnits } from '@core/pcbUnits';
import { BoardLengthInput } from './dialogs/BoardLengthInput';

const empty = (): PcbRoutingRules => ({ pairs: [], lengthTargets: [], pairTargets: [] });
export function BoardPairSettings({ project, boardId, view, disabled, changeView }: { project: Project; boardId: string; view: PcbViewSettings; disabled: boolean; changeView(patch: Partial<PcbViewSettings>): void }) {
  const [adding, setAdding] = useState(false);
  const pairs = project.pcb.routing?.pairs ?? [], selected = adding ? undefined : pairs.find((pair) => pair.id === view.routePairId);
  return <><label className="pcb-routing-field"><span>Pair</span><select aria-label="Differential pair" value={adding ? '' : selected?.id ?? ''} disabled={disabled} onChange={(event) => { setAdding(!event.target.value); changeView({ routePairId: event.target.value || null }); }}><option value="">New pair…</option>{pairs.map((pair) => <option key={pair.id} value={pair.id}>{pair.name}</option>)}</select></label>
    <PairEditor key={selected?.id ?? 'new'} project={project} boardId={boardId} pair={selected} disabled={disabled} saved={(id) => { setAdding(false); changeView({ routePairId: id }); }} />
  </>;
}

function PairEditor({ project, boardId, pair, disabled, saved }: { project: Project; boardId: string; pair?: PcbDifferentialPair; disabled: boolean; saved(id: string | null): void }) {
  const [source, setSource] = useState(() => structuredClone(project.pcb.routing ?? null));
  const rules = pcbConfiguration(project.pcb).rules;
  const units = pcbUnits(project.pcb);
  const [draft, setDraft] = useState(() => ({ name: pair?.name ?? '', positiveNetId: pair?.positiveNetId ?? '', negativeNetId: pair?.negativeNetId ?? '', width: pair?.width ?? rules.signalWidth, gap: pair?.gap ?? rules.clearance, viaGap: pair?.viaGap ?? rules.clearance }));
  const [busy, setBusy] = useState(false);
  const save = async (remove = false) => {
    const routing = structuredClone(source ?? empty());
    let id = pair?.id ?? 'DP1';
    if (!pair) { let n = 1; while (routing.pairs.some((pair) => pair.id === 'DP' + n)) n++; id = 'DP' + n; }
    const value: PcbDifferentialPair = { id, ...draft };
    routing.pairs = routing.pairs.filter((pair) => pair.id !== id);
    if (!remove) routing.pairs.push(value); else routing.pairTargets = routing.pairTargets.filter((target) => target.pairId !== id);
    setBusy(true);
    const result = await dispatch({ type: 'pcb.configure', projectId: project.id, boardId, configuration: { routing }, expected: { routing: source } });
    setBusy(false);
    if (result) { setSource(structuredClone(routing)); saved(remove ? null : id); }
  };
  return <form onSubmit={(event) => { event.preventDefault(); void save(); }}><fieldset disabled={disabled || busy}>
    <label className="pcb-routing-field"><span>Name</span><input aria-label="Pair name" required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
    {(['positiveNetId', 'negativeNetId'] as const).map((field) => <label className="pcb-routing-field" key={field}><span>{field === 'positiveNetId' ? 'Positive net' : 'Negative net'}</span><select aria-label={field === 'positiveNetId' ? 'Positive net' : 'Negative net'} required value={draft[field]} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}><option value="">Choose net…</option>{project.nets.map((net) => <option key={net.id} value={net.id}>{net.name}</option>)}</select></label>)}
    {(['width', 'gap', 'viaGap'] as const).map((field) => <label className="pcb-routing-field" key={field}><span>{(field === 'width' ? 'Width' : field === 'gap' ? 'Gap' : 'Via gap') + ' · ' + units}</span><BoardLengthInput aria-label={(field === 'width' ? 'Pair width in ' : field === 'gap' ? 'Pair gap in ' : 'Pair via gap in ') + units} required units={units} min={.1} max={field === 'width' ? 10 : 5} value={draft[field]} change={(value) => setDraft((current) => ({ ...current, [field]: value }))} /></label>)}
    <div className="pcb-routing-panel-actions"><button className="btn sm primary">{busy ? 'Saving…' : pair ? 'Save pair' : 'Add pair'}</button>{pair && <button type="button" className="btn sm ghost" onClick={() => void save(true)}>Remove pair</button>}</div>
  </fieldset></form>;
}
