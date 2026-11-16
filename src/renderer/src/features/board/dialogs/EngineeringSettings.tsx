import { useState } from 'react';
import type { PcbEngineeringSpec } from '@core/pcbEngineeringSpec';
import type { PcbUnits } from '@core/pcbUnits';
import { BoardLengthInput } from './BoardLengthInput';

interface Props { profile: PcbEngineeringSpec | null; nets: { id: string; name: string }[]; units?: PcbUnits; change(profile: PcbEngineeringSpec | null): void }
const fields = [
  ['temperatureRise', 'Allowed temperature rise · °C', 1, 100, 1], ['ambient', 'Design ambient · °C', -40, 125, 1],
  ['minCopper', 'Guaranteed finished copper · mm', .001, .2, .001], ['minPlating', 'Guaranteed hole plating · mm', .001, .2, .001],
  ['widthTolerance', 'Track / land width loss · %', 0, 50, 1], ['drillTolerance', 'Finished drill reduction · mm', 0, .5, .01],
] as const;
const blank = (): PcbEngineeringSpec => ({ temperatureRise: NaN, ambient: NaN, minCopper: NaN, minPlating: NaN, widthTolerance: NaN, drillTolerance: NaN, currents: [], notes: [], sources: [] });
const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** Explicit engineering assumptions; creating a profile never invents current or material limits. */
export function EngineeringSettings({ profile, nets, units = 'mm', change }: Props) {
  const [chosen, setChosen] = useState('');
  if (!profile) return <><p className="pcb-note">No engineering limits set. Current capacity and temperature checks need an explicit profile; no fabrication approval is inferred.</p><button type="button" className="btn" onClick={() => change(blank())}>Set engineering limits</button></>;
  const unused = nets.filter((net) => !profile.currents.some((item) => item.netId === net.id)), next = unused.some((net) => net.id === chosen) ? chosen : unused[0]?.id;
  return <>
    <p className="pcb-note">These are design assumptions to confirm with the fabricator and physical tests. Every conductor on a declared net is screened at its full current; no parallel sharing is assumed.</p>
    <div className="pcb-fields">{fields.map(([key, label, min, max, step]) => {
      const scale = key === 'widthTolerance' ? 100 : 1, value = profile[key] * scale;
      if (key === 'minCopper' || key === 'minPlating' || key === 'drillTolerance') return <label className="pcb-field" key={key}><span>{label.replace(' · mm', '')} · {units}</span><BoardLengthInput units={units} min={min} max={max} step={step} value={value} change={(mm) => change({ ...profile, [key]: mm })} /></label>;
      return <label className="pcb-field" key={key}><span>{label}</span><input type="number" min={min} max={max} step={step} value={Number.isFinite(value) ? value : ''} onChange={(event) => change({ ...profile, [key]: event.target.valueAsNumber / scale })} /></label>;
    })}</div>
    <h3>Net current budgets</h3>
    <p className="pcb-note">Choose nets connected to actual carrier pads. Existing budgets for missing or off-carrier nets stay visible until removed.</p>
    {!profile.currents.length && <p className="pcb-note">No net currents declared. Unbudgeted copper remains unrated.</p>}
    {!!profile.currents.length && <table className="pcb-table"><thead><tr><th>Net</th><th>Maximum design current · A</th><th /></tr></thead><tbody>{profile.currents.map((item) => <tr key={item.netId}><td>{nets.find((net) => net.id === item.netId)?.name ?? 'Not on this carrier'}<small> · {item.netId}</small></td><td><input aria-label={`Current for ${item.netId}`} type="number" min={0} max={35} step={.01} value={Number.isFinite(item.current) ? item.current : ''} onChange={(event) => change({ ...profile, currents: profile.currents.map((row) => row.netId === item.netId ? { ...row, current: event.target.valueAsNumber } : row) })} /></td><td><button type="button" className="btn" aria-label={`Remove current budget ${item.netId}`} onClick={() => change({ ...profile, currents: profile.currents.filter((row) => row.netId !== item.netId) })}>Remove</button></td></tr>)}</tbody></table>}
    <div className="pcb-job-actions"><select aria-label="Net to budget" value={next ?? ''} onChange={(event) => setChosen(event.target.value)} disabled={!unused.length}>{unused.map((net) => <option key={net.id} value={net.id}>{net.name} · {net.id}</option>)}{!unused.length && <option value="">No more board nets</option>}</select><button type="button" className="btn" disabled={!next || profile.currents.length >= 512} onClick={() => { if (next) change({ ...profile, currents: [...profile.currents, { netId: next, current: NaN }] }); }}>Add net</button></div>
    <details><summary>Assumption notes & sources</summary><label className="pcb-field"><span>Notes · one per line</span><textarea rows={4} defaultValue={profile.notes.join('\n')} onChange={(event) => change({ ...profile, notes: lines(event.target.value) })} /></label><label className="pcb-field"><span>Manufacturer / fabricator HTTPS sources · one per line</span><textarea rows={4} defaultValue={profile.sources.join('\n')} onChange={(event) => change({ ...profile, sources: lines(event.target.value) })} /></label></details>
    <p className="pcb-note">Removing this profile clears only its assumptions and budgets. Copper, footprints and other board settings remain shared engineering data.</p><button type="button" className="btn" onClick={() => change(null)}>Remove engineering limits</button>
  </>;
}
