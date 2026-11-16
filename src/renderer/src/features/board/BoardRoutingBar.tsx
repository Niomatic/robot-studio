import { AlertCircle, CheckCircle2, LoaderCircle, SlidersHorizontal } from 'lucide-react';
import type { DrcFinding } from '@core/boardCircuit';
import type { NativeRouteMeasurements, NativeRouteMode } from '@core/pcbNativeRouting';
import type { PcbViewSettings } from '@core/pcbView';
import { formatPcbLength, formatPcbValue, type PcbUnits } from '@core/pcbUnits';
import type { BoardPathDraft } from './boardRouteDraft';
import './pcbRouting.css';

export type RoutingSettingsTab = 'route' | 'pairs' | 'tuning';
export const ROUTING_LABELS: Record<NativeRouteMode, string> = { single: 'Track', differential: 'Differential pair', 'tune-length': 'Tune length', 'tune-pair': 'Tune pair', 'tune-skew': 'Tune skew' };
const WIDTHS = [.1, .15, .2, .25, .3, .4, .5, .6, .8, 1, 1.5, 2, 3];
interface Props {
  units?: PcbUnits;
  native?: boolean; fallbackReason?: string; displaced?: number;
  availableModes?: NativeRouteMode[];
  view: PcbViewSettings; draft: BoardPathDraft | null;
  status: 'idle' | 'checking' | 'clear' | 'blocked' | 'error';
  problems: DrcFinding[]; saving: boolean; canBack: boolean;
  measurements?: NativeRouteMeasurements; settingsOpen: boolean;
  changeView(patch: Partial<PcbViewSettings>): void;
  settings(tab?: RoutingSettingsTab): void;
  via(): void; back(): void; finish(): void; cancel(): void; flip(): void;
}

/** The canvas keeps only the active gesture; engineering details open in a local panel. */
export function BoardRoutingBar({ units = 'mm', native = false, fallbackReason, displaced = 0, availableModes = ['single'], view, draft, status, problems, saving, canBack, measurements, settingsOpen, changeView, settings, via, back, finish, cancel, flip }: Props) {
  const tuning = native && view.routeOperation.startsWith('tune-');
  const Icon = saving ? LoaderCircle : status === 'blocked' || status === 'error' ? AlertCircle : CheckCircle2;
  const measured = measurements && (view.routeOperation === 'tune-skew' ? measurements.skew : measurements.length);
  const widths = view.routeWidth !== null && !WIDTHS.includes(view.routeWidth) ? [...WIDTHS, view.routeWidth] : WIDTHS;
  return <section className={'pcb-routing-bar compact ' + status + (saving ? ' saving' : '')} aria-label="PCB routing controls">
    <div className="pcb-routing-settings">
      {native ? <select aria-label="Routing operation" value={view.routeOperation} disabled={saving || !!draft} onChange={(event) => {
        const mode = event.target.value as NativeRouteMode;
        changeView({ routeOperation: mode, routeTarget: null, ...(mode !== 'single' ? { routeMode: '45' } : {}) });
        if (mode.startsWith('tune-')) settings('tuning'); else if (mode === 'differential') settings('pairs');
      }}>{!availableModes.includes(view.routeOperation) && <option value={view.routeOperation} disabled>{ROUTING_LABELS[view.routeOperation]} · unavailable</option>}{Object.entries(ROUTING_LABELS).filter(([value]) => availableModes.includes(value as NativeRouteMode)).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select> : <span className="pcb-routing-provider" title={fallbackReason}>Manual routing</span>}
      {draft && <span className="pcb-routing-net" title={draft.net}>{draft.net}</span>}
      {(!native || view.routeOperation === 'single') && <select aria-label="Routing width" value={view.routeWidth ?? 'rule'} disabled={saving} onChange={(event) => changeView({ routeWidth: event.target.value === 'rule' ? null : Number(event.target.value) })}>
        <option value="rule">{draft ? `${formatPcbLength(draft.width, units)} · net` : 'Net width'}</option>{widths.map((width) => <option key={width} value={width}>{formatPcbLength(width, units)}</option>)}
      </select>}
      {tuning && measured !== undefined && <span className="pcb-routing-result" title="Native KiCad path measurement">{formatPcbValue(measured, units)} / {measurements?.target === undefined ? '—' : formatPcbValue(measurements.target, units)} {units}</span>}
      {draft && <span className="pcb-routing-check" role="status" title={native ? 'KiCad PNS · ' + status : 'Manual route · ' + status}><Icon size={12} />{saving ? 'Checking…' : problems.length || status === 'blocked' ? 'Blocked' : status === 'error' ? 'Unavailable' : measurements?.tuningStatus === 'tuned' ? 'In tolerance' : measurements?.tuningStatus === 'too-short' ? 'Too short' : measurements?.tuningStatus === 'too-long' ? 'Too long' : 'Clear'}</span>}
      {displaced > 0 && <span className="pcb-routing-displaced">{displaced} displaced</span>}
      <button type="button" className="pcb-routing-open" aria-label="Routing settings" title="Routing settings" aria-expanded={settingsOpen} onClick={() => settings()}><SlidersHorizontal size={13} /><span>Settings</span></button>
      {draft && <div className="pcb-routing-actions" role="group" aria-label="Route actions">
        {tuning ? <button type="button" disabled={saving} title="Flip meander side (Space)" onClick={flip}>Flip side<kbd>Space</kbd></button> : <><button type="button" disabled={saving} title="Place a through via (V)" onClick={via}>Via<kbd>V</kbd></button><button type="button" disabled={saving || view.routeMode === 'free'} title="Change bend posture (Space)" onClick={flip}>Bend<kbd>Space</kbd></button>{canBack && <button type="button" disabled={saving} title="Back (Backspace)" onClick={back}>Back<kbd>⌫</kbd></button>}</>}
        <button type="button" className="pcb-routing-finish" disabled={saving || status !== 'clear'} title="Check and store one Undo step (Enter)" onClick={finish}>Finish<kbd>Enter</kbd></button><button type="button" disabled={saving} onClick={cancel}>Cancel<kbd>Esc</kbd></button>
      </div>}
    </div>
    {problems.length > 0 && <div className="pcb-routing-problem" title={problems.map((problem) => problem.message).join('\n')}><AlertCircle size={12} /><span>{problems[0].message}{problems.length > 1 ? ` · ${problems.length - 1} more` : ''}</span></div>}
  </section>;
}
