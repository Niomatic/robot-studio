import { Eye, EyeOff, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { PAPER_NAMES, SCALES, scaleName } from '@core/drawing/layout';
import { DIMENSION_KINDS, OPTIONAL_VIEWS, type OptionalView } from '@core/drawing/setup';
import type { Projection } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { annotationOf, ITEM_NAMES, ownerLabel, VIEW_NAMES, type Drawn } from './drawingModel';

/**
 * The panel beside the sheet (brief 211): the sheet's setup while nothing is picked — paper, scale, projection, how holes
 * are shown, which views, who drew it, the drawing's own dimensions and what was added —, else what is picked: a
 * dimension's tolerance and text, a note's words, the drawing's own dimension to hide or put back, a view.
 */

/** A view's direction in words: the side of the part it looks at, in the part's own frame. */
function seenFrom([x, y, z]: number[]): string {
  const words: [number, string, string][] = [[x, 'the right (+X)', 'the left (−X)'], [y, 'the back (+Y)', 'the front (−Y)'], [z, 'above (+Z)', 'below (−Z)']];
  const big = words.filter(([v]) => Math.abs(v) > 0.2);
  return big.length ? big.map(([v, plus, minus]) => (v > 0 ? plus : minus)).join(', ') : '—';
}

const KIND_ICON: Record<string, string> = { ordinates: 'Places', size: 'Size', callout: 'Hole', radius: 'Radius', chamfer: 'Chamfer' };

export function DrawingPanel({ moduleId, drawn, selected, select }: { moduleId: string; drawn: Drawn; selected: string | null; select(owner: string | null): void }) {
  return (
    <aside className="dw-panel workspace-dock-scroll" aria-label="Drawing properties">
      {selected ? <Picked moduleId={moduleId} drawn={drawn} owner={selected} select={select} /> : <Sheet moduleId={moduleId} drawn={drawn} select={select} />}
    </aside>
  );
}

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="dw-section">
      <header>
        <h3>{title}</h3>
        {right}
      </header>
      {children}
    </section>
  );
}

function Seg<T extends string | number>({ value, options, set }: { value: T; options: { value: T; label: string; title?: string }[]; set(v: T): void }) {
  return (
    <div className="seg dw-seg">
      {options.map((o) => (
        <button key={String(o.value)} className={o.value === value ? 'on' : ''} title={o.title} onClick={() => set(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A text field kept until it is left or Enter is pressed: one command for what was typed, not one a key. */
function Field({ value, set, placeholder, area, numeric }: { value: string; set(v: string): void; placeholder?: string; area?: boolean; numeric?: boolean }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const done = () => text !== value && set(text);
  const common = { className: 'input', value: text, placeholder, onChange: (e: { target: { value: string } }) => setText(e.target.value), onBlur: done };
  return area ? (
    <textarea {...common} rows={3} onKeyDown={(e) => e.stopPropagation()} />
  ) : (
    <input
      {...common}
      inputMode={numeric ? 'decimal' : undefined}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') done();
        if (e.key === 'Escape') setText(value);
      }}
    />
  );
}

function Sheet({ moduleId, drawn, select }: { moduleId: string; drawn: Drawn; select(owner: string | null): void }) {
  const { data } = drawn;
  const setup = useApp((s) => s.project?.customModules.find((m) => m.id === moduleId)?.manufacturing?.drawing);
  const projection = useApp((s) => s.project?.projection ?? 'first');
  const sheet = (patch: Record<string, unknown>) => void dispatch({ type: 'drawing.sheet', id: moduleId, ...patch });
  const hidden = new Set<string>(data.hidden_views);
  const toggleView = (v: OptionalView) => sheet({ hide: hidden.has(v) ? [...hidden].filter((x) => x !== v) : [...hidden, v] });
  const own = data.annotations;
  const hiddenOwn = own.filter((a) => a.hidden);
  return (
    <>
      <Section title="Sheet">
        <label className="dw-row">
          <span>Paper</span>
          <Seg value={data.sheet} options={PAPER_NAMES.map((p) => ({ value: p, label: p }))} set={(paper) => sheet({ paper })} />
        </label>
        <label className="dw-row">
          <span>Scale</span>
          <select className="input" value={setup?.scale ?? ''} onChange={(e) => sheet({ scale: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Largest that fits ({data.scale})</option>
            {SCALES.map((s) => (
              <option key={s} value={s}>
                {scaleName(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="dw-row">
          <span>Projection</span>
          <Seg<Projection> value={projection} options={[{ value: 'first', label: 'First', title: 'First angle (ISO): the plan under the main view' }, { value: 'third', label: 'Third', title: 'Third angle: the plan over the main view' }]} set={(p) => void dispatch({ type: 'project.meta', projection: p })} />
        </label>
        <label className="dw-row">
          <span>Holes</span>
          <Seg value={setup?.holes ?? 'auto'} options={[{ value: 'auto', label: 'Auto', title: `Now: ${data.holes_shown === 'table' ? 'in a table' : 'on the views'} — on the views while there are few` }, { value: 'dimensioned', label: 'Views', title: 'Every hole located by ordinates, each group called out' }, { value: 'table', label: 'Table', title: 'Tagged on the views, sized and located in the hole table' }]} set={(h) => sheet({ holes: h === 'auto' ? null : h })} />
        </label>
        <div className="dw-row">
          <span>Views</span>
          <div className="dw-views">
            {OPTIONAL_VIEWS.map((v) => (
              <button key={v} className={`dw-chip ${hidden.has(v) ? '' : 'on'}`} title={hidden.has(v) ? `Show the ${VIEW_NAMES[v].toLowerCase()} view` : `Leave out the ${VIEW_NAMES[v].toLowerCase()} view`} onClick={() => toggleView(v)}>
                {hidden.has(v) ? <EyeOff size={12} /> : <Eye size={12} />} {VIEW_NAMES[v]}
              </button>
            ))}
          </div>
        </div>
        <label className="dw-row">
          <span>Drawn by</span>
          <Field value={setup?.title?.drawn ?? ''} placeholder="Name or initials" set={(drawn) => sheet({ title: { drawn: drawn || null } })} />
        </label>
        <div className="dw-actions">
          {setup?.at && (
            <button className="btn sm" onClick={() => sheet({ at: null })}>
              <RotateCcw size={13} /> Views back in place
            </button>
          )}
          {hiddenOwn.length > 0 && (
            <button className="btn sm" onClick={() => hiddenOwn.forEach((a) => void dispatch({ type: 'drawing.annotation', id: moduleId, key: a.key, hidden: false }))}>
              <Eye size={13} /> Show {hiddenOwn.length} hidden
            </button>
          )}
        </div>
      </Section>

      <Section title="Its own dimensions" right={<span className="dw-count">{own.length}</span>}>
        <p className="dw-help">Measured from the solid: every face that steps the part and every hole from corner 0 of its view, call-outs, radii, chamfers. Drag one to move it; hide what is not wanted.</p>
        <ul className="dw-list">
          {own.map((a) => (
            <li key={a.key} className={a.hidden ? 'off' : ''}>
              <button className="dw-li" onClick={() => !a.hidden && select(`auto:${a.key}`)} title={a.text}>
                <span className="dw-kind">{KIND_ICON[a.kind] ?? a.kind}</span>
                <span className="dw-text">{a.text}</span>
              </button>
              <button className="icon-btn sm" title={a.hidden ? 'Show it again' : 'Hide it'} onClick={() => void dispatch({ type: 'drawing.annotation', id: moduleId, key: a.key, hidden: !a.hidden })}>
                {a.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Added" right={<span className="dw-count">{data.items.length}</span>}>
        {data.items.length ? (
          <ul className="dw-list">
            {data.items.map((i) => (
              <li key={i.item.id} className={i.dangling ? 'dangling' : ''}>
                <button className="dw-li" onClick={() => select(`item:${i.item.id}`)}>
                  <span className="dw-kind">{i.item.id}</span>
                  <span className="dw-text">{i.label ?? (i.item.kind === 'note' ? i.item.text : ITEM_NAMES[i.item.kind])}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dw-help">Nothing yet. Dimension (D) adds a distance, a diameter or a radius on the part; Note (N) and Leader note (E) add words.</p>
        )}
      </Section>

      {(data.coverage.length > 0 || data.warnings.length > 0) && (
        <Section title="Look at">
          <ul className="dw-notes">
            {data.warnings.map((w) => (
              <li key={w} className="warn">
                {w}
              </li>
            ))}
            {data.coverage.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function Picked({ moduleId, drawn, owner, select }: { moduleId: string; drawn: Drawn; owner: string; select(owner: string | null): void }) {
  const { data } = drawn;
  const head = (
    <header className="dw-picked">
      <h3>{ownerLabel(owner, data)}</h3>
      <button className="btn sm" onClick={() => select(null)}>
        Sheet
      </button>
    </header>
  );
  if (owner.startsWith('item:')) {
    const drawnItem = data.items.find((i) => i.item.id === owner.slice(5));
    if (!drawnItem) return head;
    const item = drawnItem.item;
    const put = (patch: Record<string, unknown>) => void dispatch({ type: 'drawing.item', id: moduleId, item: Object.fromEntries(Object.entries({ ...item, ...patch }).filter(([, v]) => v !== undefined && v !== '' && v !== null)) });
    const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));
    return (
      <>
        {head}
        <Section title={ITEM_NAMES[item.kind]}>
          {drawnItem.dangling && <p className="dw-warn">The part changed under it: it no longer stands on what it measured. Move it or remove it.</p>}
          {DIMENSION_KINDS.includes(item.kind) && (
            <>
              <div className="dw-row">
                <span>Measures</span>
                <b className="dw-value">{drawnItem.value !== undefined ? `${drawnItem.value}${item.kind === 'angle' ? '°' : ' mm'}` : '–'}</b>
              </div>
              <div className="dw-row">
                <span>Reads</span>
                <b className="dw-value">{drawnItem.label}</b>
              </div>
              <label className="dw-row">
                <span>Tolerance</span>
                <div className="dw-pair">
                  <Field numeric value={(item as { upper?: number }).upper?.toString() ?? ''} placeholder="+ upper" set={(v) => put({ upper: num(v) })} />
                  <Field numeric value={(item as { lower?: number }).lower?.toString() ?? ''} placeholder="− lower" set={(v) => put({ lower: num(v) })} />
                </div>
              </label>
              <label className="dw-row">
                <span>Fit</span>
                <Field value={(item as { fit?: string }).fit ?? ''} placeholder="H7, g6 …" set={(fit) => put({ fit })} />
              </label>
              <label className="dw-row">
                <span>Prefix</span>
                <Field value={(item as { prefix?: string }).prefix ?? ''} placeholder="4×" set={(prefix) => put({ prefix })} />
              </label>
              <label className="dw-row">
                <span>Text instead</span>
                <Field value={(item as { text?: string }).text ?? ''} placeholder="The measured value" set={(text) => put({ text })} />
              </label>
              <label className="dw-row check">
                <input type="checkbox" checked={!!(item as { reference?: boolean }).reference} onChange={(e) => put({ reference: e.target.checked || undefined })} />
                <span>Reference dimension, in brackets</span>
              </label>
            </>
          )}
          {item.kind === 'note' && (
            <>
              <label className="dw-row">
                <span>Text</span>
                <Field area value={item.text} set={(text) => text.trim() && put({ text })} />
              </label>
              <label className="dw-row">
                <span>Size</span>
                <Field numeric value={String(item.size ?? 3.5)} set={(v) => put({ size: num(v) })} />
              </label>
              <label className="dw-row check">
                <input type="checkbox" checked={!!item.bold} onChange={(e) => put({ bold: e.target.checked || undefined })} />
                <span>Bold</span>
              </label>
            </>
          )}
          <div className="dw-actions">
            <button className="btn sm danger" onClick={() => void dispatch({ type: 'drawing.remove', id: moduleId, items: [item.id] }).then(() => select(null))}>
              <Trash2 size={13} /> Remove
            </button>
          </div>
        </Section>
      </>
    );
  }
  if (owner.startsWith('auto:')) {
    const a = annotationOf(data, owner.slice(5));
    if (!a) return head;
    return (
      <>
        {head}
        <Section title="The drawing's own">
          <p className="dw-help">{a.text}</p>
          {a.values && (
            <ul className="dw-values">
              {a.values.map((v) => (
                <li key={v.value}>
                  <b>{v.value}</b> <span>{v.of.join(', ')}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="dw-actions">
            {a.moved && (
              <button className="btn sm" onClick={() => void dispatch({ type: 'drawing.annotation', id: moduleId, key: a.key, moved: null })}>
                <RotateCcw size={13} /> Put back
              </button>
            )}
            <button className="btn sm" onClick={() => void dispatch({ type: 'drawing.annotation', id: moduleId, key: a.key, hidden: true }).then(() => select(null))}>
              <EyeOff size={13} /> Hide
            </button>
          </div>
        </Section>
      </>
    );
  }
  if (owner.startsWith('view:')) {
    const id = owner.slice(5);
    const view = data.views.find((v) => v.id === id);
    return (
      <>
        {head}
        <Section title="View">
          <p className="dw-help">{id === 'iso' ? 'A picture of the part, never measured.' : `Seen from ${view ? seenFrom(view.seen_from) : '—'}, at ${view?.scale ?? data.scale}. Drag it to move it: the views in line with the main view stay in line.`}</p>
          <div className="dw-actions">
            <button className="btn sm" onClick={() => void dispatch({ type: 'drawing.sheet', id: moduleId, at: id === 'main' ? null : { [id]: null } })}>
              <RotateCcw size={13} /> Put back
            </button>
            {(OPTIONAL_VIEWS as readonly string[]).includes(id) && (
              <button className="btn sm" onClick={() => void dispatch({ type: 'drawing.sheet', id: moduleId, hide: [...data.hidden_views, id] }).then(() => select(null))}>
                <EyeOff size={13} /> Leave it out
              </button>
            )}
          </div>
        </Section>
      </>
    );
  }
  return head;
}
