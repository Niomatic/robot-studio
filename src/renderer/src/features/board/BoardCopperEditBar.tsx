import { AlertCircle, CheckCircle2, LoaderCircle } from 'lucide-react';
import type { PcbViewSettings } from '@core/pcbView';
import type { CopperGesture } from './useNativeCopperDrag';
import './pcbRouting.css';

interface Props {
  gesture: CopperGesture; active: boolean; via: boolean; saving: boolean; status: 'idle' | 'checking' | 'clear' | 'blocked' | 'error';
  problems: { message: string }[]; view: PcbViewSettings;
  changeView(patch: Partial<PcbViewSettings>): void; finish(): void; cancel(): void;
}

export function BoardCopperEditBar({ gesture, active, via, saving, status, problems, view, changeView, finish, cancel }: Props) {
  const Icon = saving ? LoaderCircle : status === 'blocked' || status === 'error' ? AlertCircle : CheckCircle2;
  return <section className={'pcb-routing-bar compact ' + status + (saving ? ' saving' : '')} aria-label="Copper edit controls">
    <div className="pcb-routing-settings">
      <span className="pcb-routing-provider">{gesture === 'slide' ? 'Slide track' : 'Drag corner / via'}</span>
      {!active && <span>{gesture === 'slide' ? 'Click a track segment' : 'Click a track corner or via'}</span>}
      {active && gesture === 'drag' && !via ? <span>Highlight collisions</span> : <select aria-label="Copper edit behavior" title="Via drag and track slide behavior; corner drag checks collisions" value={view.routeBehavior} disabled={active || saving} onChange={(event) => changeView({ routeBehavior: event.target.value as PcbViewSettings['routeBehavior'] })}>
        <option value="shove">Shove</option><option value="walkaround">Walk around</option><option value="highlight">Highlight collisions</option>
      </select>}
      {active && <><span className="pcb-routing-check" role="status"><Icon size={12} />{saving ? 'Checking…' : status === 'clear' ? 'Clear' : status === 'error' ? 'Unavailable' : 'Blocked'}</span><div className="pcb-routing-actions" role="group" aria-label="Copper edit actions"><button className="pcb-routing-finish" disabled={saving || status !== 'clear'} title="Check connections and rules, then save one Undo step" onClick={finish}>Finish<kbd>Enter</kbd></button><button disabled={saving} onClick={cancel}>Cancel<kbd>Esc</kbd></button></div></>}
    </div>
    {problems.length > 0 && <div className="pcb-routing-problem" title={problems.map((problem) => problem.message).join('\n')}><AlertCircle size={12} /><span>{problems[0].message}</span></div>}
  </section>;
}
