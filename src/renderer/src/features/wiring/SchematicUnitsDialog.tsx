import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { symbolLayout } from '@core/schematic';
import { withSymbolEdit, type SymbolUnits } from '@core/schematicSymbolEdits';
import { suggestedUnits, unitsOf } from '@core/schematicUnits';
import { dispatch, useApp, useLookup } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import '@/features/wiring/schematicUnits.css';

const KIND: Record<string, string> = { power_in: 'power in', power_out: 'power out', ground: 'ground', io: 'in / out', input: 'input', output: 'output', passive: 'passive' };

/**
 * A module's box drawn as sub-components (brief 166, S3g): one part, one footprint, its pins in several boxes kept in one bundle on
 * the sheet. Split at a click — supplies apart, ports by their names — then refined: sub-components named, added and taken away,
 * pins ticked and moved from one to another. Every part of the module follows; nothing is connected or disconnected.
 */
export function SchematicUnitsDialog({ moduleId, close }: { moduleId: string; close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const def = lookup(moduleId);
  const [draft, setDraft] = useState<SymbolUnits>(() => (def ? unitsOf(def) : { names: [], of: {} }));
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const split = draft.names.length >= 2;
  const preview = useMemo(() => def && symbolLayout(withSymbolEdit(def, { units: draft })), [def, draft]);
  if (!def?.pins) return null;
  const unitOf = (pin: string) => (split ? draft.of[pin] ?? 1 : 1);
  const counts = draft.names.map((_, i) => def.pins!.filter((pin) => unitOf(pin.id) === i + 1).length);
  const empty = split ? draft.names.filter((_, i) => !counts[i]) : [];
  const parts = project.parts.filter((part) => part.moduleId === moduleId).map((part) => part.id);
  const suggest = (how: 'power' | 'prefix') => { const next = suggestedUnits(def, how); if (next) { setDraft(next); setTicked(new Set()); } };
  const rename = (i: number, name: string) => setDraft((now) => ({ ...now, names: now.names.map((item, k) => (k === i ? name : item)) }));
  const add = () => setDraft((now) => now.names.length >= 32 ? now : now.names.length ? { ...now, names: [...now.names, `Part ${now.names.length + 1}`] } : { names: ['A', 'B'], of: {} });
  // A sub-component taken away gives its pins to the first; those after it move up one.
  const remove = (i: number) => setDraft((now) => {
    const names = now.names.filter((_, k) => k !== i);
    if (names.length < 2) return { names: [], of: {} };
    const of = Object.fromEntries(Object.entries(now.of).flatMap(([pin, unit]) => unit === i + 1 ? [] : [[pin, unit > i + 1 ? unit - 1 : unit]]));
    return { names, of };
  });
  const moveTicked = (to: number) => { setDraft((now) => ({ ...now, of: { ...now.of, ...Object.fromEntries([...ticked].map((pin) => [pin, to])) } })); setTicked(new Set()); };
  const tick = (pin: string) => setTicked((now) => { const next = new Set(now); if (next.has(pin)) next.delete(pin); else next.add(pin); return next; });
  const tickAll = (unit: number, on: boolean) => setTicked((now) => { const next = new Set(now); for (const pin of def.pins!) if (unitOf(pin.id) === unit) { if (on) next.add(pin.id); else next.delete(pin.id); } return next; });
  const save = async () => {
    if (busy || empty.length || draft.names.some((name) => !name.trim())) return;
    setBusy(true);
    const result = await dispatch({ type: 'schematic.symbol.units', moduleId, units: split ? { names: draft.names.map((name) => name.trim()), of: Object.fromEntries(Object.entries(draft.of).filter(([, unit]) => unit > 1)) } : { names: [], of: {} } });
    setBusy(false);
    if (result) close();
  };
  const groups = split ? draft.names.map((name, i) => ({ index: i + 1, name })) : [{ index: 1, name: 'One box' }];
  const view = preview && { x: preview.bounds.x0 - 10, y: preview.bounds.y0 - 10, w: preview.bounds.x1 - preview.bounds.x0 + 20, h: preview.bounds.y1 - preview.bounds.y0 + 20 };
  return <SchematicModal wide title={`Sub-components of ${def.name}`} description={`One part, one footprint, its ${def.pins.length} pins in several boxes kept together in a bundle on the sheet. ${parts.length > 1 ? `All ${parts.length} parts of it follow (${parts.join(', ')}).` : parts.length ? `${parts[0]} follows.` : ''} Nothing is connected or disconnected.`} close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body schematic-units">
        <div className="schematic-units-quick">
          <span>Split at a click</span>
          <button type="button" className="btn sm" disabled={!suggestedUnits(def, 'power')} onClick={() => suggest('power')}>Supplies apart</button>
          <button type="button" className="btn sm" disabled={!suggestedUnits(def, 'prefix')} onClick={() => suggest('prefix')}>By name: ports, banks</button>
          <button type="button" className="btn sm ghost" disabled={!split} onClick={() => { setDraft({ names: [], of: {} }); setTicked(new Set()); }}>One box</button>
        </div>
        <div className="schematic-units-chips" role="list" aria-label="Sub-components">
          {draft.names.map((name, i) => <span key={i} role="listitem" className={`schematic-units-chip${counts[i] ? '' : ' empty'}`}>
            <input aria-label={`Name of sub-component ${i + 1}`} value={name} maxLength={40} onChange={(event) => rename(i, event.target.value)} />
            <small>{counts[i]}</small>
            <button type="button" className="icon-btn" aria-label={`Take ${name} away: its pins go to the first`} onClick={() => remove(i)}><X size={12} /></button>
          </span>)}
          <button type="button" className="btn sm ghost" disabled={draft.names.length >= 32} onClick={add}><Plus size={13} />{split ? 'Sub-component' : 'Split into sub-components'}</button>
        </div>
        <div className="schematic-units-body">
          <div className="schematic-units-pins">
            {groups.map((group) => {
              const pins = def.pins!.filter((pin) => unitOf(pin.id) === group.index);
              const all = pins.length > 0 && pins.every((pin) => ticked.has(pin.id));
              return <section key={group.index}>
                <h4><label><input type="checkbox" checked={all} disabled={!split || !pins.length} onChange={(event) => tickAll(group.index, event.target.checked)} />{group.name}</label><small>{pins.length} pin{pins.length === 1 ? '' : 's'}</small></h4>
                {pins.map((pin) => <label key={pin.id} className="schematic-units-pin">
                  <input type="checkbox" disabled={!split} checked={ticked.has(pin.id)} onChange={() => tick(pin.id)} />
                  <b>{pin.name}</b>{pin.name !== pin.id && <small>{pin.id}</small>}<em>{KIND[pin.kind]}</em>
                </label>)}
                {!pins.length && <p className="kicad-note">No pin yet: tick pins and move them here, or take it away.</p>}
              </section>;
            })}
          </div>
          {preview && view && <svg className="schematic-units-preview" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label="The part as it will be drawn">
            {preview.bundle && <rect className="schematic-units-bundle" x={preview.bundle.x0} y={preview.bundle.y0} width={preview.bundle.x1 - preview.bundle.x0} height={preview.bundle.y1 - preview.bundle.y0} rx={10} />}
            <SymbolDrawing primitives={preview.primitives} />
            {preview.units?.map((unit) => <text key={unit.index} className="schematic-units-label" x={unit.dx} y={unit.dy - 10}>{unit.name}</text>)}
          </svg>}
        </div>
        {split && <div className="schematic-units-move">
          <span>{ticked.size ? `${ticked.size} pin${ticked.size === 1 ? '' : 's'} ticked: move to` : 'Tick pins to move them to another sub-component'}</span>
          {draft.names.map((name, i) => <button type="button" key={i} className="btn sm" disabled={!ticked.size} onClick={() => moveTicked(i + 1)}>{name || `${i + 1}`}</button>)}
        </div>}
        {!!empty.length && <p className="kicad-note">{empty.join(', ')} {empty.length === 1 ? 'has' : 'have'} no pin: give {empty.length === 1 ? 'it' : 'them'} pins or take {empty.length === 1 ? 'it' : 'them'} away.</p>}
      </div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || !!empty.length || draft.names.some((name) => !name.trim())}>{busy ? 'Saving…' : 'Save'}</button></footer>
    </form>
  </SchematicModal>;
}
