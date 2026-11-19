import { Eye, EyeOff, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Toolpath, ToolpathSource, ToolpathSummary } from '@core/gcode';
import { durationText } from '@core/slicing';
import { sizeText } from './clock';
import type { ToolpathView } from './ToolpathScene';

const metres = (mm: number) => (mm >= 1000 ? `${(mm / 1000).toFixed(2)} m` : `${Math.round(mm)} mm`);
const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g * 10) / 10} g`);
const pct = (share: number) => (share >= 0.1 ? `${Math.round(share * 100)} %` : share > 0 ? `${(share * 100).toFixed(1)} %` : '—');

function Fact({ value, label, sub }: { value: ReactNode; label: string; sub?: string }) {
  return (
    <div className="tp-fact">
      <b>{value}</b>
      <span>{label}</span>
      {sub && <i>{sub}</i>}
    </div>
  );
}

function Toggle({ on, label, detail, set }: { on: boolean; label: string; detail: string; set(on: boolean): void }) {
  return (
    <label className="tp-opt" title={detail}>
      <span>
        <b>{label}</b>
        <i>{detail}</i>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={`tp-toggle ${on ? 'on' : ''}`} onClick={() => set(!on)}>
        <span />
      </button>
    </label>
  );
}

/**
 * What the program does, beside its picture: how long it takes and what it uses, each feature with its colour and its
 * share of the time — a click hides it or shows it again —, what is drawn, and what is worth knowing before it is run.
 */
export function SidePanel({ tp, summary, source, view, setView, code, setCode, grams: sliceGrams }: { tp: Toolpath; summary: ToolpathSummary; source: ToolpathSource; view: ToolpathView; setView(v: ToolpathView): void; code: boolean; setCode(on: boolean): void; grams?: number }) {
  const additive = tp.process === 'additive';
  const work = tp.features.map((f, i) => ({ f, i })).filter(({ f }) => f.work).sort((a, b) => b.f.time_s - a.f.time_s);
  const travel = tp.features.map((f, i) => ({ f, i })).filter(({ f }) => !f.work);
  const total = tp.totals.time_s || 1;
  const toggle = (i: number) => {
    const hidden = new Set(view.hidden);
    if (hidden.has(i)) hidden.delete(i);
    else hidden.add(i);
    setView({ ...view, hidden });
  };
  const size = summary.size_mm;
  return (
    <aside className="tp-side">
      <div className="tp-facts">
        <Fact value={durationText(tp.totals.time_s)} label={additive ? 'To print' : 'To run'} sub={tp.timeSource === 'slicer' ? 'as the slicer estimated it' : 'at the feeds, without acceleration'} />
        {additive ? <Fact value={metres(tp.totals.filament_mm)} label="Filament" sub={sliceGrams ? grams(sliceGrams) : undefined} /> : <Fact value={metres(tp.totals.work_mm)} label="Cutting" sub={`${metres(tp.totals.travel_mm)} of rapids`} />}
        {additive ? <Fact value={tp.layerZ.length} label="Layers" sub={summary.layer_height_mm ? `${summary.layer_height_mm} mm each` : undefined} /> : <Fact value={tp.bounds.work ? `${tp.bounds.work.min[2].toFixed(2)} mm` : '—'} label="Deepest" sub={`${tp.layerZ.length} depth ${tp.layerZ.length === 1 ? 'level' : 'levels'}`} />}
        <Fact value={size ? `${size.map((v) => Math.round(v)).join(' × ')}` : '—'} label="Size, mm" sub={additive ? 'the part, as it is printed' : 'what is cut'} />
      </div>

      <h4>{additive ? 'What it lays down' : tp.process === 'subtractive' ? 'What it cuts' : 'What it does'}</h4>
      <div className="tp-feats">
        {work.map(({ f, i }) => {
          const on = !view.hidden.has(i);
          return (
            <button key={f.name} className={`tp-feat ${on ? '' : 'off'}`} title={on ? `Hide ${f.name}` : `Show ${f.name}`} onClick={() => toggle(i)}>
              <span className="tp-sw" style={{ background: view.colors[i] }} />
              <span className="tp-feat-name">{f.name}</span>
              <span className="tp-feat-bar">
                <i style={{ width: `${Math.max(2, (f.time_s / total) * 100)}%`, background: view.colors[i] }} />
              </span>
              <span className="tp-feat-pc">{pct(f.time_s / total)}</span>
              {on ? <Eye size={13} /> : <EyeOff size={13} />}
            </button>
          );
        })}
        {!work.length && <p className="tp-none">Nothing in this program lays down or cuts material.</p>}
      </div>

      <h4>Show</h4>
      {travel.length > 0 && <Toggle on={view.travel} label={additive ? 'Travel moves' : 'Rapids'} detail={`${metres(tp.totals.travel_mm)} through the air, ${pct(travel.reduce((n, t) => n + t.f.time_s, 0) / total)} of the time`} set={(travel) => setView({ ...view, travel })} />}
      <Toggle on={view.tool} label={additive ? 'The nozzle' : 'The cutter'} detail={additive ? 'Where the bead is laid at this moment' : `Where it cuts at this moment${tp.toolDiameters[tp.tools[0]] ? `, Ø${tp.toolDiameters[tp.tools[0]]} mm as the program says` : ''}`} set={(tool) => setView({ ...view, tool })} />
      {additive && <Toggle on={view.onlyLayer} label="Only this layer" detail="The layer being made, without the ones under it" set={(onlyLayer) => setView({ ...view, onlyLayer })} />}
      <Toggle on={code} label="The G-code" detail="The lines the machine is on, beside the picture" set={setCode} />

      {summary.findings.length > 0 && (
        <>
          <h4>Before it runs</h4>
          {summary.findings.map((f) => (
            <p key={f.text} className={`tp-finding ${f.severity}`}>
              {f.severity === 'warning' ? <TriangleAlert size={13} /> : <Info size={13} />}
              <span>{f.text}</span>
            </p>
          ))}
        </>
      )}
      {tp.notes.map((n) => (
        <p key={n} className="tp-finding info">
          <Info size={13} />
          <span>{n}</span>
        </p>
      ))}

      <div className="tp-file">
        <b title={source.path}>{source.file}</b>
        <span>
          {sizeText(source.bytes)} · {tp.totals.lines.toLocaleString('en')} lines · {tp.count.toLocaleString('en')} moves
        </span>
        {source.slicer && (
          <span>
            {source.slicer} · {source.profiles}
          </span>
        )}
      </div>
    </aside>
  );
}
