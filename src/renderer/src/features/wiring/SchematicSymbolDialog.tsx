import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { symbolLayout } from '@core/schematic';
import { SYMBOL_SIDES, withSymbolEdit, type SymbolEdit } from '@core/schematicSymbolEdits';
import type { SymbolSide } from '@core/symbols';
import { dispatch, useApp, useLookup } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

const SIDE_WORDS: Record<SymbolSide, string> = { left: 'Left', top: 'Top', right: 'Right', bottom: 'Bottom' };
const SIDES: SymbolSide[] = ['left', 'top', 'right', 'bottom'];

/**
 * The symbol editor of a module drawn as a box (brief 166, S3c): each pin on the left, right, top or bottom, in the order it
 * reads, with the box drawn as it will be. What changes is how this project draws every symbol of the module — not the
 * module, its pins or what they are connected to.
 */
export function SchematicSymbolDialog({ moduleId, close }: { moduleId: string; close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const def = lookup(moduleId);
  // The module as it is drawn now (an edit already applied), its pins in the order its box reads them.
  const start = useMemo(() => {
    if (!def?.pins) return [];
    const layout = symbolLayout(def);
    const order = (side: SymbolSide) => layout.pins.filter((pin) => pin.side === side).sort((a, b) => (side === 'top' || side === 'bottom' ? a.x - b.x : a.y - b.y));
    return SIDES.flatMap((side) => order(side).map((pin) => ({ id: pin.pin.id, side })));
  }, [def]);
  const [pins, setPins] = useState(start);
  const [busy, setBusy] = useState(false);
  const draft: SymbolEdit = { pins };
  const preview = useMemo(() => def && symbolLayout(withSymbolEdit({ ...def }, draft)), [def, pins]);
  if (!def?.pins) return null;
  const nameOf = (id: string) => def.pins!.find((pin) => pin.id === id)?.name ?? id;
  const move = (id: string, by: -1 | 1) => setPins((now) => {
    const at = now.findIndex((pin) => pin.id === id), side = now[at].side;
    const same = now.map((pin, i) => ({ pin, i })).filter(({ pin }) => pin.side === side);
    const k = same.findIndex(({ i }) => i === at), other = same[k + by];
    if (!other) return now;
    const next = [...now];
    [next[at], next[other.i]] = [next[other.i], next[at]];
    return next;
  });
  const setSide = (id: string, side: SymbolSide) => setPins((now) => [...now.filter((pin) => pin.id !== id), { id, side }]);
  const save = async (reset = false) => {
    if (busy) return;
    setBusy(true);
    const result = await dispatch({ type: 'schematic.symbol.set', moduleId, pins: reset ? null : pins });
    setBusy(false);
    if (result) close();
  };
  const edited = !!project.symbolEdits?.[moduleId];
  const parts = project.parts.filter((part) => part.moduleId === moduleId).map((part) => part.id);
  const view = preview && { x: -60, y: -60, w: preview.width + 120, h: preview.height + 120 };
  return <SchematicModal wide title={`Symbol of ${def.name}`} description={`Which side of the box each pin stands on, in the order it reads. ${parts.length > 1 ? `All ${parts.length} symbols of it follow (${parts.join(', ')}).` : 'Its symbol follows.'} The pins and their connections stay as they are.`} close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body schematic-symbol-editor">
        <div className="schematic-symbol-pins" role="list" aria-label="Pins">
          {SIDES.map((side) => <section key={side}>
            <h4>{SIDE_WORDS[side]} · {pins.filter((pin) => pin.side === side).length}</h4>
            {pins.filter((pin) => pin.side === side).map((pin, i, list) => <div key={pin.id} className="schematic-symbol-pin" role="listitem">
              <b>{nameOf(pin.id)}</b>{nameOf(pin.id) !== pin.id && <small>{pin.id}</small>}
              <span className="schematic-symbol-pin-tools">
                <button type="button" className="icon-btn" aria-label={`Move ${pin.id} up`} disabled={i === 0} onClick={() => move(pin.id, -1)}><ArrowUp size={12} /></button>
                <button type="button" className="icon-btn" aria-label={`Move ${pin.id} down`} disabled={i === list.length - 1} onClick={() => move(pin.id, 1)}><ArrowDown size={12} /></button>
                <select aria-label={`Side of ${pin.id}`} value={pin.side} onChange={(event) => setSide(pin.id, event.target.value as SymbolSide)}>{SYMBOL_SIDES.map((item) => <option key={item} value={item}>{SIDE_WORDS[item]}</option>)}</select>
              </span>
            </div>)}
          </section>)}
        </div>
        {preview && view && <svg className="schematic-symbol-preview" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label="The box as it will be drawn">
          <rect className="body" width={preview.width} height={preview.height} />
          {preview.pins.map(({ pin, x, y, side }) => {
            const vertical = side === 'top' || side === 'bottom';
            const edge = vertical ? { x, y: side === 'top' ? 0 : preview.height } : { x: side === 'left' ? 0 : preview.width, y };
            const label: { x: number; y: number; anchor: 'start' | 'end'; rotate: boolean } = vertical
              ? { x: x + 4, y: side === 'top' ? 34 : preview.height - 6, anchor: side === 'top' ? 'end' : 'start', rotate: true }
              : { x: side === 'left' ? 8 : preview.width - 8, y: y + 5, anchor: side === 'left' ? 'start' : 'end', rotate: false };
            return <g key={pin.id}>
              <line x1={edge.x} y1={edge.y} x2={x} y2={y} />
              <text x={label.x} y={label.y} textAnchor={label.anchor} transform={label.rotate ? `rotate(-90 ${label.x} ${label.y})` : undefined}>{pin.name}</text>
            </g>;
          })}
        </svg>}
      </div>
      <footer>
        {edited && <button type="button" className="btn" style={{ marginRight: 'auto' }} disabled={busy} onClick={() => void save(true)}><RotateCcw size={13} />The module's own</button>}
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </footer>
    </form>
  </SchematicModal>;
}
