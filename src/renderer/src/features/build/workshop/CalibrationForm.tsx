import { Download, Ruler, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GAUGE, GAUGE_HOW } from '@core/gauge';
import { calibrationFor, compensation, type Calibration, type CalibrationPoint, type Machine } from '@core/workshop';
import { request, useApp } from '@/state/store';
import { GaugeArt } from './GaugeArt';

const OUTSIDES = [...GAUGE.pegs, GAUGE.width];
const key = (kind: 'hole' | 'outside', nominal: number) => `${kind}:${nominal}`;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}`;

/** What the fields hold for a calibration: each size of the gauge as the text typed for it. */
function fieldsOf(cal: Calibration | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of cal?.holes ?? []) out[key('hole', p.nominal)] = String(p.measured);
  for (const p of cal?.outsides ?? []) out[key('outside', p.nominal)] = String(p.measured);
  return out;
}

/**
 * A printer's calibration for one material (brief 174): the gauge to print, and beside each of its sizes what
 * the caliper reads. What is saved here is measured; an agent's first estimate shows in the fields until then.
 */
export function CalibrationForm({ machine }: { machine: Machine }) {
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const [material, setMaterial] = useState(machine.calibrations[0]?.material ?? machine.materials[0] ?? '');
  const existing = calibrationFor(machine, material);
  const [fields, setFields] = useState(() => fieldsOf(existing));
  // Another material, or a calibration an agent just wrote: the fields show what is kept.
  useEffect(() => setFields(fieldsOf(existing)), [existing]);

  const read = (kind: 'hole' | 'outside', sizes: readonly number[]): CalibrationPoint[] =>
    sizes.flatMap((nominal) => {
      const measured = Number(fields[key(kind, nominal)]?.replace(',', '.'));
      return Number.isFinite(measured) && measured > 0 ? [{ nominal, measured }] : [];
    });
  const holes = read('hole', GAUGE.holes);
  const outsides = read('outside', OUTSIDES);
  const draft = { hole_mm: undefined, outside_mm: undefined, ...compensation({ material, source: 'measured', holes, outsides }) };
  const ready = material.trim() !== '' && holes.length + outsides.length > 0;

  const save = async () => {
    const done = await request<Machine>('workshop.setCalibration', { id: machine.id, calibration: { material: material.trim(), source: 'measured', holes, outsides } });
    if (done) toast('info', `${machine.name} is calibrated for ${material.trim()}.`);
  };
  const saveGauge = async () => {
    const done = await request<{ path?: string }>('workshop.gauge');
    if (done?.path) toast('info', `Saved ${done.path}`);
  };

  const row = (kind: 'hole' | 'outside', nominal: number, label: string) => {
    const k = key(kind, nominal);
    const measured = Number(fields[k]?.replace(',', '.'));
    const off = Number.isFinite(measured) && measured > 0 ? measured - nominal : null;
    return (
      <label key={k} className="wk-cal-row">
        <span className="wk-cal-nominal">{label}</span>
        <input className="input num" inputMode="decimal" placeholder={nominal.toFixed(2)} value={fields[k] ?? ''} onChange={(e) => setFields({ ...fields, [k]: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        <span className={`wk-cal-off ${off === null ? '' : Math.abs(off) > 0.3 ? 'far' : 'near'}`}>{off === null ? '' : signed(off)}</span>
      </label>
    );
  };

  return (
    <div className="wk-cal">
      <div className="wk-cal-top">
        <div className="wk-cal-material">
          <label>Material</label>
          <input className="input" list={`wk-materials-${machine.id}`} value={material} placeholder="PETG" onChange={(e) => setMaterial(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <datalist id={`wk-materials-${machine.id}`}>
            {[...new Set([...machine.materials, ...machine.calibrations.map((c) => c.material)])].map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        {existing ? (
          <span className={`wk-source ${existing.source}`} title={existing.note}>
            {existing.source === 'measured' ? 'Measured' : 'Estimated — not measured yet'}
            {existing.at ? ` · ${new Date(existing.at).toLocaleDateString()}` : ''}
          </span>
        ) : (
          <span className="wk-source none">Not calibrated for this material</span>
        )}
      </div>

      <div className="wk-cal-gauge">
        <GaugeArt />
        <ol>
          {GAUGE_HOW.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
        <button className="btn" title={desktop ? 'Save the gauge as an STL for your slicer' : 'Writes the gauge into the exports folder of the app'} onClick={() => void saveGauge()}>
          <Download size={14} /> Save the gauge (STL)
        </button>
      </div>

      <div className="wk-cal-grid">
        <div>
          <div className="section-title">Holes — inside jaws</div>
          {GAUGE.holes.map((d) => row('hole', d, `Ø${d}`))}
        </div>
        <div>
          <div className="section-title">Pegs and the plate's width — outside jaws</div>
          {GAUGE.pegs.map((d) => row('outside', d, `Ø${d}`))}
          {row('outside', GAUGE.width, `${GAUGE.width} wide`)}
        </div>
      </div>

      <div className="wk-cal-result">
        <Ruler size={14} />
        {draft.hole_mm === undefined && draft.outside_mm === undefined ? (
          <span>Enter what the caliper reads: the studio works out what to tell the slicer.</span>
        ) : (
          <span>
            Tell the slicer:{' '}
            {draft.hole_mm !== undefined && (
              <>
                open holes by <b>{signed(draft.hole_mm)} mm</b>
              </>
            )}
            {draft.hole_mm !== undefined && draft.outside_mm !== undefined && ' · '}
            {draft.outside_mm !== undefined && (
              <>
                move outside walls by <b>{signed(draft.outside_mm)} mm</b>
              </>
            )}
          </span>
        )}
      </div>

      <div className="wk-actions">
        {existing && (
          <button className="btn ghost" onClick={() => void request('workshop.removeCalibration', { id: machine.id, material: existing.material })}>
            <Trash2 size={13} /> Remove this calibration
          </button>
        )}
        <button className="btn primary" disabled={!ready} onClick={() => void save()}>
          Save as measured
        </button>
      </div>
    </div>
  );
}
