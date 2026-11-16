import { useMemo, useState } from 'react';
import { CircleDot, Plus, Search, Trash2 } from 'lucide-react';
import type { PcbNetClass, PcbNetClasses } from '@core/pcbNetClasses';
import type { PcbRuleOverrides } from '@core/pcbConfiguration';
import { pcbNetRules, type PcbNetRules } from '@core/pcbNetRules';
import type { ModuleLookup, Project } from '@core/types';
import { addNetClass, assignNetClass, removeNetClass } from './netClassDraft';
import { RuleDiagram } from './RuleDiagram';
import { formatPcbLength, type PcbUnits } from '@core/pcbUnits';
import { BoardLengthInput } from './BoardLengthInput';

interface Props { current: Project; draft: Project; lookup: ModuleLookup; rules: PcbRuleOverrides; units?: PcbUnits; value: PcbNetClasses | null; change(value: PcbNetClasses | null): void }
const fields = [['minWidth', 'Minimum width'], ['trackWidth', 'Preferred width'], ['maxWidth', 'Maximum width'], ['clearance', 'Copper clearance']] as const;
const resolved = (project: Project, lookup: ModuleLookup, id: string): PcbNetRules | null => { try { return pcbNetRules(project, lookup, id); } catch { return null; } };

/** Explicit class membership is a local form draft; only the parent Apply commits it. */
export function NetClassSettings({ current, draft, lookup, rules, units = 'mm', value, change }: Props) {
  const length = (value: number | undefined) => formatPcbLength(value ?? NaN, units);
  const [selected, setSelected] = useState<string | null>(null), [query, setQuery] = useState('');
  const classes = value?.classes ?? [], active = classes.find((item) => item.id === selected);
  const update = (patch: Partial<PcbNetClass>) => { if (active && value) change({ ...value, classes: classes.map((item) => item.id === active.id ? { ...item, ...patch } : item) }); };
  const add = () => { const result = addNetClass(value, rules); change(result.value); setSelected(result.id); };
  const filtered = useMemo(() => draft.nets.filter((net) => `${net.name} ${net.id}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [draft.nets, query]);
  const visible = filtered.slice(0, 100);
  return <>
    <div className="pcb-setup-class-grid"><aside className="pcb-setup-class-list" aria-label="Net class selection">
      <button type="button" className={!active ? 'active' : ''} aria-pressed={!active} onClick={() => setSelected(null)}><b>Board defaults</b><small>Unassigned nets</small></button>
      {classes.map((item) => <button type="button" key={item.id} className={active?.id === item.id ? 'active' : ''} aria-pressed={active?.id === item.id} onClick={() => setSelected(item.id)}><b>{item.name || 'Unnamed class'}</b><small>{value!.assignments.filter((assignment) => assignment.classId === item.id).length} assigned nets · {item.id}</small></button>)}
      <button type="button" className="pcb-setup-add-class" disabled={classes.length >= 128} onClick={add}><Plus size={14} />Add class</button>
    </aside><section className="pcb-setup-card pcb-setup-class-editor">
      {active ? <><h3>{active.name || 'Unnamed class'}<span className="pcb-setup-meta">{active.id}</span><button type="button" className="icon-btn" aria-label={`Delete net class ${active.name}`} title="Delete class and return its nets to board defaults" onClick={() => { if (value) change(removeNetClass(value, active.id)); setSelected(null); }}><Trash2 size={14} /></button></h3>
        <div className="pcb-setup-width-range" aria-label="Class width limits">{(['minWidth', 'trackWidth', 'maxWidth'] as const).map((key, index) => <div key={key} className={index === 1 ? 'preferred' : ''}><i style={{ height: Number.isFinite(active[key]) && active.maxWidth > 0 ? Math.max(3, Math.min(45, active[key] / active.maxWidth * 45)) : 3 }} /><span>{['Min', 'Preferred', 'Max'][index]} {length(active[key])}</span></div>)}</div>
        <div className="pcb-fields"><label className="pcb-field pcb-setup-full-field"><span>Class name</span><input value={active.name} maxLength={120} onChange={(event) => update({ name: event.target.value })} /></label>{fields.map(([key, label]) => <label className="pcb-field" key={key}><span>{label} · {units}</span><BoardLengthInput units={units} min={.1} max={key === 'clearance' ? 5 : 10} step={.01} value={active[key]} change={(value) => update({ [key]: value })} /></label>)}</div>
        <label className="pcb-setup-checkbox"><input type="checkbox" checked={active.viaDrill !== undefined} onChange={(event) => { if (event.target.checked) update({ viaDrill: rules.viaDrill, viaDiameter: rules.viaDiameter }); else if (value) { const { viaDrill: _drill, viaDiameter: _diameter, ...rest } = active; change({ ...value, classes: classes.map((item) => item.id === active.id ? rest : item) }); } }} /><CircleDot size={15} />Override through-via dimensions</label>
        {active.viaDrill !== undefined ? <div className="pcb-fields"><label className="pcb-field"><span>Via drill · {units}</span><BoardLengthInput units={units} min={.2} max={3} step={.05} value={active.viaDrill} change={(viaDrill) => update({ viaDrill })} /></label><label className="pcb-field"><span>Via diameter · {units}</span><BoardLengthInput units={units} min={.4} max={5} step={.05} value={active.viaDiameter!} change={(viaDiameter) => update({ viaDiameter })} /></label></div> : <p className="pcb-note">Inherited through-via: Ø {length(rules.viaDrill)} drill / Ø {length(rules.viaDiameter)} copper.</p>}
        <p className="pcb-note">Deleting this class returns its nets to board defaults. Existing copper is not resized by changing rules.</p>
      </> : <><h3>Board defaults</h3><RuleDiagram units={units} kind="clearance" clearance={rules.clearance} /><p className="pcb-note">Unassigned nets use board signal or power widths and copper clearance from Design rules. Add a named class to override these values for chosen nets.</p><div className="pcb-setup-default-values"><span>Signal <b>{length(rules.signalWidth)}</b></span><span>Power <b>{length(rules.powerWidth)}</b></span><span>Clearance <b>{length(rules.clearance)}</b></span></div></>}
    </section></div>
    <div className="pcb-setup-net-heading"><h3>Actual board nets <small>Explicit assignments</small></h3><label className="pcb-setup-net-search"><Search size={14} /><input type="search" aria-label="Find board net" placeholder="Find a net…" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
    {!draft.nets.length ? <p className="pcb-note">This board has no electrical nets. Connect its assigned components in Schematic first.</p> : <div className="pcb-setup-table-scroll"><table className="pcb-table pcb-setup-net-table"><thead><tr><th>Net</th><th>Net class</th><th>Preferred width</th><th>Clearance</th><th>Width limits / via</th></tr></thead><tbody>{visible.map((net) => {
      const next = resolved(draft, lookup, net.id), saved = resolved(current, lookup, net.id), assigned = value?.assignments.find((item) => item.netId === net.id)?.classId ?? '';
      const changed = next && saved && JSON.stringify(next) !== JSON.stringify(saved);
      return <tr key={net.id}><td><b>{net.name}</b><small>{net.id}</small></td><td><select aria-label={`Net class for ${net.name}`} value={assigned} disabled={!classes.length} onChange={(event) => { if (value) change(assignNetClass(value, net.id, event.target.value)); }}><option value="">Board defaults</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name || item.id}</option>)}</select>{changed && <small className="pcb-setup-draft-label">Draft · not applied</small>}</td><td>{length(next?.trackWidth)}{changed && <small>Saved {length(saved?.trackWidth)}</small>}</td><td>{length(next?.clearance)}{changed && <small>Saved {length(saved?.clearance)}</small>}</td><td>{length(next?.minWidth)} – {length(next?.maxWidth)}<small>Via Ø {length(next?.viaDiameter)} / drill {length(next?.viaDrill)}</small>{changed && (next.viaDiameter !== saved.viaDiameter || next.viaDrill !== saved.viaDrill) && <small>Saved Ø {length(saved.viaDiameter)} / {length(saved.viaDrill)}</small>}</td></tr>;
    })}</tbody></table></div>}
    {filtered.length > visible.length && <p className="pcb-note">Showing the first 100 of {filtered.length} matching nets. Search by net name or ID to narrow the list.</p>}
    {!filtered.length && !!draft.nets.length && <p className="pcb-note">No board nets match this search.</p>}
    <p className="pcb-note">Values above are your draft; changed rows also show saved rules. Copper between different nets must satisfy both clearances. Pair coupling rules are separate.</p>
  </>;
}
