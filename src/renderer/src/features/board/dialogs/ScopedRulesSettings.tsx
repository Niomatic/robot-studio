import { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import { describeScopedRule, normalizePcbScopedRule, RULE_SCOPES, type PcbRuleScope, type PcbScopedRule } from '@core/pcbScopedRules';
import { boardLayerName } from '../layerPresentation';
import type { PcbUnits } from '@core/pcbUnits';
import type { Project } from '@core/types';
import { dispatch } from '@/state/store';
import { BoardLengthInput } from './BoardLengthInput';
import './scopedRules.css';

interface Props { project: Project; /** The board's own view of the project: its nets and layout. */ board: Project; boardId: string; units: PcbUnits }
const SCOPE_NAMES: Record<PcbRuleScope['kind'], string> = { nets: 'Nets', classes: 'Two net classes', layers: 'Layers', area: 'Area' };
const SCOPE_MEANING: Record<PcbRuleScope['kind'], string> = {
  nets: 'Copper of these nets, against everything near it.',
  classes: 'Copper of the first class against copper of the second (the same class twice: within it).',
  layers: 'Everything on these copper layers.',
  area: 'Whatever lies in or crosses this area of the board — Altium’s room.',
};

/** A new rule's starting point: an area in the middle of the board, a clearance one step over the board's. */
function fresh(board: Project, used: string[]): PcbScopedRule {
  let index = 1; while (used.includes(`RULE${index}`)) index++;
  const { width, height } = board.pcb, { rules } = pcbConfiguration(board.pcb), x = width / 4, y = height / 4;
  return { id: `RULE${index}`, name: `Rule ${index}`, scope: { kind: 'area', polygon: [[x, y], [x * 3, y], [x * 3, y * 3], [x, y * 3]] }, clearance: +(rules.clearance * 2).toFixed(3) };
}

/**
 * Scoped design rules (brief 159): a list of the board's rules and the one picked, edited and saved on its own — each
 * Save, toggle or delete is one Undo step, apart from the rest of Board setup and its Apply.
 */
export function ScopedRulesSettings({ project, board, boardId, units }: Props) {
  const rules = board.pcb.scopedRules ?? [];
  const [picked, setPicked] = useState<string | null>(rules[0]?.id ?? null), [draft, setDraft] = useState<PcbScopedRule | null>(null);
  const saved = rules.find((rule) => rule.id === picked) ?? null, rule = draft ?? saved;
  const netName = (id: string) => board.nets.find((net) => net.id === id)?.name ?? id;
  const className = (id: string) => board.pcb.netClasses?.classes.find((item) => item.id === id)?.name ?? id;
  let error = '';
  if (draft) { try { normalizePcbScopedRule(draft, board.pcb, board.nets.map((net) => net.id)); } catch (cause) { error = (cause as Error).message; } }
  const scope = { projectId: project.id, boardId };
  const save = async () => { if (draft && !error && await dispatch({ type: 'pcb.rule.set', ...scope, rule: draft, expected: saved } as never)) { setPicked(draft.id); setDraft(null); } };
  const toggle = (item: PcbScopedRule) => { const { disabled: _, ...rest } = item; void dispatch({ type: 'pcb.rule.set', ...scope, rule: item.disabled ? rest : { ...item, disabled: true }, expected: item } as never); };
  const remove = async (item: PcbScopedRule) => { if (await dispatch({ type: 'pcb.rule.remove', ...scope, ids: [item.id] } as never)) { setPicked(null); setDraft(null); } };
  return <>
    <p className="pcb-note pcb-scoped-intro">A scoped rule tightens what applies in its scope — a wider clearance round a high-voltage side, wider tracks on outer layers. KiCad enforces it in its check, its pour filler and every routed edit. Each rule is saved on its own, as one step; to loosen a rule for some nets, give them a net class.</p>
    <div className="pcb-setup-class-grid"><aside className="pcb-setup-class-list" aria-label="Scoped rules">
      {rules.map((item) => <button type="button" key={item.id} className={(picked === item.id && !draft ? 'active' : '') + (item.disabled ? ' off' : '')} aria-pressed={picked === item.id} onClick={() => { setPicked(item.id); setDraft(null); }}><b>{item.name}</b><small>{item.disabled ? 'Off · ' : ''}{SCOPE_NAMES[item.scope.kind]}</small></button>)}
      {draft && !saved && <button type="button" className="active" aria-pressed><b>{draft.name}</b><small>New · not saved</small></button>}
      <button type="button" className="pcb-setup-add-class" disabled={rules.length >= 64 || (!!draft && !saved)} onClick={() => { setDraft(fresh(board, rules.map((item) => item.id))); setPicked(null); }}><Plus size={14} />Add rule</button>
    </aside><section className="pcb-setup-card pcb-setup-class-editor">
      {rule ? <RuleEditor key={rule.id + (draft ? ':draft' : '')} rule={rule} board={board} units={units} edit={(next) => setDraft(next)} netName={netName} className={className}
        footer={<div className="pcb-scoped-actions">
          {error && draft && <p className="pcb-form-error" role="alert">{error}</p>}
          {saved && !draft && <><label className="pcb-setup-checkbox"><input type="checkbox" checked={!saved.disabled} onChange={() => toggle(saved)} />In effect</label><button type="button" className="btn sm" onClick={() => void remove(saved)}><Trash2 size={13} />Delete</button></>}
          {draft && <><button type="button" className="btn sm" onClick={() => setDraft(null)}>Cancel</button><button type="button" className="btn sm primary" disabled={!!error} onClick={() => void save()}>Save rule</button></>}
        </div>} />
        : <><h3>No scoped rules</h3><p className="pcb-note">The board’s design rules and its net classes apply everywhere. Add a rule to ask more of some nets, two classes, some layers or an area.</p></>}
    </section></div>
  </>;
}

interface EditorProps { rule: PcbScopedRule; board: Project; units: PcbUnits; edit(next: PcbScopedRule): void; netName(id: string): string; className(id: string): string; footer: React.ReactNode }

function RuleEditor({ rule, board, units, edit, netName, className, footer }: EditorProps) {
  const [query, setQuery] = useState('');
  const layers = pcbConfiguration(board.pcb).copperLayers, classes = board.pcb.netClasses?.classes ?? [];
  const set = (patch: Partial<PcbScopedRule>) => {
    const next = { ...rule, ...patch };
    // A track width with neither limit is no track width at all.
    if (next.trackWidth && next.trackWidth.min === undefined && next.trackWidth.max === undefined) delete next.trackWidth;
    else if (next.trackWidth) next.trackWidth = Object.fromEntries(Object.entries(next.trackWidth).filter(([, value]) => value !== undefined));
    edit(next);
  };
  const kind = (next: PcbRuleScope['kind']) => {
    if (next === rule.scope.kind) return;
    const { width, height } = board.pcb, x = width / 4, y = height / 4;
    set({ scope: next === 'nets' ? { kind: 'nets', nets: board.nets.slice(0, 1).map((net) => net.id) } : next === 'classes' ? { kind: 'classes', a: classes[0]?.id ?? '', b: classes[1]?.id ?? classes[0]?.id ?? '' } : next === 'layers' ? { kind: 'layers', layers: ['top'] } : { kind: 'area', polygon: [[x, y], [x * 3, y], [x * 3, y * 3], [x, y * 3]] } });
  };
  const nets = useMemo(() => board.nets.filter((net) => net.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0, 80), [board.nets, query]);
  const box = rule.scope.kind === 'area' ? ((xs: number[], ys: number[]) => ({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }))(rule.scope.polygon.map(([x]) => x), rule.scope.polygon.map(([, y]) => y)) : null;
  const rect = (b: { x: number; y: number; w: number; h: number }): [number, number][] => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
  const layerPicker = (chosen: PcbCopperLayer[] | undefined, change: (next: PcbCopperLayer[] | undefined) => void, all: boolean) => <div className="pcb-scoped-layers" role="group" aria-label="Copper layers">
    {all && <label className="pcb-setup-checkbox"><input type="checkbox" checked={!chosen} onChange={(event) => change(event.target.checked ? undefined : ['top'])} />All copper</label>}
    {(!all || chosen) && layers.map((layer) => <label key={layer} className="pcb-setup-checkbox"><input type="checkbox" checked={!!chosen?.includes(layer)} onChange={(event) => change(event.target.checked ? [...(chosen ?? []), layer] : (chosen ?? []).filter((item) => item !== layer))} />{boardLayerName(layer)}</label>)}
  </div>;
  /** One limit of the rule: a box that turns it on, and its value under it. */
  const limit = (label: string, value: number | undefined, turn: (on: boolean) => void, change: (value: number) => void) => <div className="pcb-scoped-limit">
    <label className="pcb-setup-checkbox"><input type="checkbox" checked={value !== undefined} onChange={(event) => turn(event.target.checked)} />{label} · {units}</label>
    {value !== undefined && <div className="pcb-field"><BoardLengthInput aria-label={label} units={units} min={.05} max={10} step={.05} value={value} change={change} /></div>}
  </div>;
  const scope = rule.scope;
  return <>
    <h3>{rule.name || 'Unnamed rule'}<span className="pcb-setup-meta">{rule.id}</span></h3>
    <p className="pcb-scoped-what">{(() => { try { return describeScopedRule(rule, netName, className); } catch { return ''; } })()}</p>
    <div className="pcb-fields"><label className="pcb-field pcb-setup-full-field"><span>Name</span><input value={rule.name} maxLength={80} onChange={(event) => set({ name: event.target.value })} /></label></div>
    <div className="pcb-field"><span>Scope</span><div className="seg" role="radiogroup" aria-label="Rule scope">{RULE_SCOPES.map((key) => <button type="button" key={key} role="radio" aria-checked={scope.kind === key} className={scope.kind === key ? 'on' : ''} onClick={() => kind(key)}>{SCOPE_NAMES[key]}</button>)}</div></div>
    <p className="pcb-note">{SCOPE_MEANING[scope.kind]}</p>
    {scope.kind === 'nets' && <div className="pcb-scoped-nets">
      <label className="pcb-setup-net-search"><Search size={14} /><input type="search" aria-label="Find a net" placeholder="Find a net…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="pcb-scoped-netlist">{nets.map((net) => <label key={net.id} className="pcb-setup-checkbox"><input type="checkbox" checked={scope.nets.includes(net.id)} onChange={(event) => set({ scope: { kind: 'nets', nets: event.target.checked ? [...scope.nets, net.id] : scope.nets.filter((id) => id !== net.id) } })} />{net.name}</label>)}</div>
      <small className="pcb-setup-meta">{scope.nets.length} chosen</small>
    </div>}
    {scope.kind === 'classes' && (classes.length ? <div className="pcb-fields">{(['a', 'b'] as const).map((side) => <label key={side} className="pcb-field"><span>{side === 'a' ? 'Copper of' : 'Against'}</span><select value={scope[side]} onChange={(event) => set({ scope: { ...scope, [side]: event.target.value } })}>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>)}</div>
      : <p className="pcb-form-error" role="alert">This board has no net classes yet. Make them on the Net classes page.</p>)}
    {scope.kind === 'layers' && layerPicker(scope.layers, (next) => set({ scope: { kind: 'layers', layers: next ?? [] } }), false)}
    {scope.kind === 'area' && box && <>
      <div className="pcb-fields">{(['x', 'y', 'w', 'h'] as const).map((key) => <label key={key} className="pcb-field"><span>{{ x: 'X', y: 'Y', w: 'Width', h: 'Height' }[key]} · {units}</span><BoardLengthInput units={units} min={key === 'w' || key === 'h' ? .5 : 0} max={key === 'x' || key === 'w' ? board.pcb.width : board.pcb.height} value={+box[key].toFixed(3)} change={(value) => set({ scope: { ...scope, polygon: rect({ ...box, [key]: value }) } })} /></label>)}</div>
      {scope.polygon.length !== 4 && <p className="pcb-note">This area has {scope.polygon.length} corners; changing its box here makes it a rectangle.</p>}
      {layerPicker(scope.layers, (next) => set({ scope: { kind: 'area', polygon: scope.polygon, ...(next ? { layers: next } : {}) } }), true)}
    </>}
    <div className="pcb-scoped-limits">
      {limit('Clearance', rule.clearance, (on) => { const { clearance: _, ...rest } = rule; edit(on ? { ...rule, clearance: +(pcbConfiguration(board.pcb).rules.clearance * 2).toFixed(3) } : rest); }, (clearance) => set({ clearance }))}
      {limit('Least track', rule.trackWidth?.min, (on) => set({ trackWidth: { ...rule.trackWidth, min: on ? pcbConfiguration(board.pcb).rules.signalWidth : undefined } }), (min) => set({ trackWidth: { ...rule.trackWidth, min } }))}
      {limit('Largest track', rule.trackWidth?.max, (on) => set({ trackWidth: { ...rule.trackWidth, max: on ? 2 : undefined } }), (max) => set({ trackWidth: { ...rule.trackWidth, max } }))}
    </div>
    {footer}
  </>;
}
