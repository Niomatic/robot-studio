import { ArrowDown, ArrowUp, ClipboardList, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { COMPONENT_CATEGORIES, componentProblems, KEEP_FOOTPRINT, PIN_KIND_WORDS, PIN_KINDS, readPinList, type ComponentPin, type ComponentSpec } from '@core/componentSpec';
import { symbolLayout } from '@core/schematic';
import type { SymbolSide } from '@core/symbols';
import { CATEGORY_LABEL, type ModuleDef, type PinKind } from '@core/types';
import { FootprintPreview } from '@/features/library/FootprintPreview';
import { useAnswer } from '@/features/library/useAnswer';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import '@/features/library/library.css';

export const EMPTY_COMPONENT: ComponentSpec = { name: '', prefix: 'U', category: 'custom', description: '', pins: [], footprint: null };

const SIDES: { id: SymbolSide; label: string }[] = [{ id: 'left', label: 'Left' }, { id: 'right', label: 'Right' }, { id: 'top', label: 'Top' }, { id: 'bottom', label: 'Bottom' }];
const EXAMPLE = '1  VCC\n2  GND\n3  SDA  io\n4  SCL  input';

/** The next free pin number: one more than the largest number there is. */
const nextNumber = (pins: ComponentPin[]) => String(Math.max(0, ...pins.map((pin) => Number(pin.number)).filter(Number.isFinite)) + 1);

/**
 * A component defined from nothing, or one of the project's own changed (brief 166, S3e): its name, designator letters and
 * kind, its pins by number — typed, or pasted from a datasheet's table — with their names, kinds and sides, and its footprint
 * from KiCad's libraries. It is shown as the sheet will draw it, beside its footprint to scale, before anything is saved.
 */
export function ComponentEditor({ initial, moduleId, known, onChange }: { initial: ComponentSpec; moduleId?: string; /** The KiCad footprint it was made with, offered again whole. */ known?: string; onChange(state: { spec: ComponentSpec; ready: boolean }): void }) {
  const [spec, setSpec] = useState(initial);
  const [paste, setPaste] = useState<string | null>(initial.pins.length ? null : '');
  const [query, setQuery] = useState('');
  const set = (patch: Partial<ComponentSpec>) => setSpec((now) => ({ ...now, ...patch }));
  const setPin = (i: number, patch: Partial<ComponentPin>) => setSpec((now) => ({ ...now, pins: now.pins.map((pin, k) => (k === i ? { ...pin, ...patch } : pin)) }));
  const movePin = (i: number, by: -1 | 1) => setSpec((now) => {
    const pins = [...now.pins], j = i + by;
    if (j < 0 || j >= pins.length) return now;
    [pins[i], pins[j]] = [pins[j], pins[i]];
    return { ...now, pins };
  });
  const problems = useMemo(() => componentProblems(spec), [spec]);
  const fromKicad = spec.footprint !== null && spec.footprint !== KEEP_FOOTPRINT;
  const words = query.trim();
  const found = useAnswer<{ total: number; footprints: string[] }>('kicad.footprints.search', fromKicad && words.length >= 2 ? { query: words, pins: spec.pins.length || undefined, limit: 60 } : null, 220);
  const preview = useAnswer<{ module: ModuleDef; warnings: string[] }>('component.preview', !problems.length && spec.footprint !== '' ? { spec, ...(moduleId ? { moduleId } : {}) } : null, 300);
  const def = preview.answer?.module;
  const ready = !problems.length && spec.footprint !== '' && !!def && !preview.waiting;
  useEffect(() => onChange({ spec, ready }), [spec, ready]);
  const layout = def && symbolLayout(def);
  const typed = !!spec.name || !!spec.pins.length;
  const readPasted = () => {
    const pins = readPinList(paste ?? '');
    if (pins.length) { set({ pins }); setPaste(null); }
  };

  return (
    <div className="component-editor">
      <div className="component-row">
        <div className="component-field component-name"><label htmlFor="component-name">Name</label><input id="component-name" data-autofocus maxLength={80} placeholder="TMP117 breakout, CAN transceiver board …" value={spec.name} onChange={(event) => set({ name: event.target.value })} /></div>
        <div className="component-field component-prefix"><label htmlFor="component-prefix">Designator</label><input id="component-prefix" maxLength={4} value={spec.prefix} onChange={(event) => set({ prefix: event.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} /></div>
        <div className="component-field component-kind"><label htmlFor="component-kind">Kind</label><select id="component-kind" value={spec.category} onChange={(event) => set({ category: event.target.value as ComponentSpec['category'] })}>{COMPONENT_CATEGORIES.map((category) => <option key={category} value={category}>{category === 'custom' ? 'Other' : CATEGORY_LABEL[category]}</option>)}</select></div>
      </div>
      <div className="component-field"><label htmlFor="component-description">What it is <span className="schematic-optional">(optional)</span></label><input id="component-description" maxLength={1000} placeholder="Temperature sensor on I2C, ±0.1 °C" value={spec.description} onChange={(event) => set({ description: event.target.value })} /></div>

      <div className="component-field">
        <div className="component-head"><label>Pins · {spec.pins.length}</label>
          <span><button type="button" className="btn ghost sm" onClick={() => setPaste(paste === null ? '' : null)}><ClipboardList size={13} />{paste === null ? 'Paste a pin list' : 'Close the list'}</button>
            <button type="button" className="btn ghost sm" onClick={() => set({ pins: [...spec.pins, { number: nextNumber(spec.pins), name: '', kind: 'io', side: spec.pins.filter((pin) => pin.side === 'left').length > spec.pins.length / 2 ? 'right' : 'left' }] })}><Plus size={13} />Add pin</button></span>
        </div>
        {paste !== null && <div className="component-paste">
          <textarea aria-label="Pin list" rows={5} spellCheck={false} placeholder={`One pin a line: its number, its name, and if you like its kind (input, output, io, power, ground, passive) and side.\n${EXAMPLE}`} value={paste} onChange={(event) => setPaste(event.target.value)} />
          <div><small className="kicad-note">Copied from a datasheet’s pin table: tabs, commas or spaces between. Headings are skipped; kinds not given follow from the names; the pins go round the box as a DIP is drawn.</small>
            <button type="button" className="btn sm" disabled={!readPinList(paste).length} onClick={readPasted}>{spec.pins.length ? `Use these ${readPinList(paste).length} pins instead` : `Use these ${readPinList(paste).length} pins`}</button></div>
        </div>}
        {!!spec.pins.length && <div className="component-pins" role="table" aria-label="Pins">
          <div className="component-pin head" role="row"><span>No.</span><span>Name</span><span>Kind</span><span>Side</span><span /></div>
          {spec.pins.map((pin, i) => <div key={i} className="component-pin" role="row">
            <input aria-label={`Number of pin ${i + 1}`} value={pin.number} maxLength={16} onChange={(event) => setPin(i, { number: event.target.value.trim() })} />
            <input aria-label={`Name of pin ${pin.number}`} value={pin.name} maxLength={40} placeholder={pin.number} onChange={(event) => setPin(i, { name: event.target.value })} />
            <select aria-label={`Kind of pin ${pin.number}`} value={pin.kind} onChange={(event) => setPin(i, { kind: event.target.value as PinKind })}>{PIN_KINDS.map((kind) => <option key={kind} value={kind}>{PIN_KIND_WORDS[kind]}</option>)}</select>
            <select aria-label={`Side of pin ${pin.number}`} value={pin.side} onChange={(event) => setPin(i, { side: event.target.value as SymbolSide })}>{SIDES.map((side) => <option key={side.id} value={side.id}>{side.label}</option>)}</select>
            <span className="component-pin-tools">
              <button type="button" className="icon-btn" aria-label={`Move pin ${pin.number} up`} disabled={i === 0} onClick={() => movePin(i, -1)}><ArrowUp size={12} /></button>
              <button type="button" className="icon-btn" aria-label={`Move pin ${pin.number} down`} disabled={i === spec.pins.length - 1} onClick={() => movePin(i, 1)}><ArrowDown size={12} /></button>
              <button type="button" className="icon-btn" aria-label={`Remove pin ${pin.number}`} onClick={() => set({ pins: spec.pins.filter((_, k) => k !== i) })}><X size={12} /></button>
            </span>
          </div>)}
        </div>}
      </div>

      <div className="component-field">
        <label>Footprint</label>
        <div className="seg component-footprint-choice" role="radiogroup" aria-label="Footprint">
          {initial.footprint === KEEP_FOOTPRINT && <button type="button" role="radio" aria-checked={spec.footprint === KEEP_FOOTPRINT} className={spec.footprint === KEEP_FOOTPRINT ? 'on' : ''} onClick={() => set({ footprint: KEEP_FOOTPRINT })}>Its own</button>}
          <button type="button" role="radio" aria-checked={fromKicad} className={fromKicad ? 'on' : ''} onClick={() => { if (fromKicad) return; set({ footprint: known ?? '' }); if (known) setQuery(known.slice(known.indexOf(':') + 1)); }}>From KiCad’s libraries</button>
          <button type="button" role="radio" aria-checked={spec.footprint === null} className={spec.footprint === null ? 'on' : ''} onClick={() => set({ footprint: null })}>None yet</button>
        </div>
        {fromKicad && <>
          <div className="kicad-search"><Search size={15} /><input aria-label="Search KiCad’s footprints" autoComplete="off" spellCheck={false} placeholder="SOIC 8, QFN-32, PinHeader 1x04 2.54, TO-220 …" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <div className="kicad-results component-footprints" role="listbox" aria-label="KiCad footprints">
            {found.answer?.footprints.map((id) => <button type="button" role="option" aria-selected={spec.footprint === id} key={id} className={`kicad-result component-footprint${spec.footprint === id ? ' active' : ''}`} onClick={() => set({ footprint: id })}><span><b>{id.slice(id.indexOf(':') + 1)}</b><small>{id.slice(0, id.indexOf(':'))}</small></span></button>)}
            {found.waiting && <p className="kicad-note">Searching…</p>}
            {!found.waiting && found.problem && <p className="kicad-note">{found.problem}</p>}
            {!found.waiting && found.answer && !found.answer.total && <p className="kicad-note">No footprint of KiCad’s holds every word of “{words}”.</p>}
            {!found.waiting && !found.answer && !found.problem && <p className="kicad-note">Type the package: its name and pin count — “SOIC 8”, “QFN-24 4x4”, “PinHeader 1x06”.{spec.footprint ? ` Chosen: ${spec.footprint}.` : ''}</p>}
          </div>
        </>}
      </div>

      {typed && !!problems.length && <ul className="std-problem component-problems">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
      {!problems.length && spec.footprint === '' && <p className="kicad-note">Choose its footprint, or “None yet” to put it on the schematic first.</p>}
      {preview.problem && <div className="std-problem">{preview.problem}</div>}
      {def && layout && <div className="std-preview">
        <div className="std-preview-head"><strong>{def.name}</strong><span className="std-tag">{spec.prefix}?</span></div>
        <div className="std-preview-art kicad-preview-art">
          <figure><div className="std-tile std-tile-symbol"><svg viewBox={`-30 -8 ${layout.width + 60} ${layout.height + 16}`} aria-hidden="true"><SymbolDrawing primitives={layout.primitives} /></svg></div><figcaption>Symbol, as the sheet will draw it</figcaption></figure>
          <figure><div className="std-tile std-tile-footprint">{def.footprint ? <FootprintPreview def={def} /> : <span className="kicad-note">No footprint yet</span>}</div><figcaption>{def.footprint ? `${def.footprint.pads?.length ?? 0} pads, to scale` : 'Footprint'}</figcaption></figure>
        </div>
        {!!preview.answer?.warnings.length && <dl><dt>Note</dt><dd>{preview.answer.warnings.join(' ')}</dd></dl>}
      </div>}
    </div>
  );
}
