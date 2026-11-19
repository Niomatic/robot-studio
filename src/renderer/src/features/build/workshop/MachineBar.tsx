import { CircleCheck, Plus, Ruler, TriangleAlert } from 'lucide-react';
import type { ShopMachine } from '@core/build';
import { coreOf, slicerName, slicerSpec, twoCompensation, twoCompensationText, xyCompensation, xyCompensationText } from '@core/slicing';
import { MACHINE_INFO, MACHINE_KINDS, calibrationText, compensation, type Calibration, type Machine } from '@core/workshop';
import { request, useApp } from '@/state/store';
import { MachineArt } from './MachineArt';
import { sizeLine } from './WorkshopDialog';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}`;
/** "Laser cutter" in a sentence is "laser cutter"; "3D printer" stays as it is. */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** What a calibration comes to for the slicer the printer is sliced with: two numbers where the slicer has a number for holes and one for outsides, one in PrusaSlicer, the two to type in without profiles. */
function calibrationNote(machine: Machine, c: Calibration): string {
  const off = compensation(c);
  if (machine.slicer && slicerSpec(coreOf(machine.slicer))?.compensation === 'two') return `${calibrationText(c)} — sliced with ${twoCompensationText(twoCompensation(off), slicerName(coreOf(machine.slicer)))}.`;
  if (machine.slicer) return `${calibrationText(c)} — sliced with ${xyCompensationText(xyCompensation(off))}.`;
  const tell = [off.hole_mm !== undefined ? `holes ${signed(off.hole_mm)} mm` : '', off.outside_mm !== undefined ? `outsides ${signed(off.outside_mm)} mm` : ''].filter(Boolean).join(', ');
  return `${calibrationText(c)}${tell ? ` — tell the slicer: ${tell}` : ''}.`;
}

/**
 * The machine a shop's parts are made on (briefs 174, 203), under the shop's head in the Make sheet: its picture, which
 * one, what it holds, and in a few marks whether every part fits it and how it is calibrated — what is wrong in a line
 * under it. Without a machine it says what adding one gives, with the one button that adds it.
 */
export function MachineBar({ entry, materials }: { entry: ShopMachine; materials: string[] }) {
  const open = useApp((s) => s.setWorkshopDialog);
  const { machine, choices, parts, shop } = entry;
  if (!machine) {
    const kind = MACHINE_KINDS.find((k) => MACHINE_INFO[k].shops.includes(shop));
    const label = kind ? lowerFirst(MACHINE_INFO[kind].label) : 'machine';
    return (
      <div className="wk-row none">
        <span className="wk-row-art">
          <MachineArt kind={kind ?? 'other'} size={36} />
        </span>
        <span className="wk-row-text">
          <b>No {label} in your workshop yet</b>
          <i>
            Add the {label} these parts are made on: the studio then checks that every part fits it
            {kind === 'printer' ? ', calibrates its holes and slices the parts for it' : ''}.
          </i>
        </span>
        <button className="btn sm" onClick={() => open(kind ? { adding: kind } : {})}>
          <Plus size={13} /> Add a {label}
        </button>
      </div>
    );
  }
  const big = parts.filter((p) => p.fit.fits === 'no');
  const upright = parts.filter((p) => p.fit.fits === 'upright');
  const uncalibrated = machine.kind === 'printer' ? materials.filter((m) => !entry.calibrations.some((c) => c.material.toLowerCase() === m.toLowerCase())) : [];
  return (
    <div className="wk-row">
      <span className="wk-row-art">
        <MachineArt kind={machine.kind} size={36} />
      </span>
      <span className="wk-row-text">
        <span className="wk-row-k">Made on</span>
        {choices.length > 1 ? (
          <select className="input" value={machine.id} title="The machine these parts are made on" onChange={(e) => void request('workshop.choose', { shop, id: e.target.value })}>
            {choices.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        ) : (
          <b>{machine.name}</b>
        )}
        <i>
          {sizeLine(machine)}
          {machine.nozzle_mm ? ` · ${machine.nozzle_mm} mm nozzle` : ''}
          {machine.kerf_mm ? ` · kerf ${machine.kerf_mm} mm` : ''}
        </i>
      </span>
      <span className="wk-chips">
        {parts.length > 0 &&
          (big.length ? (
            <span className="wk-chip bad">
              <TriangleAlert size={12} /> {big.length} too large
            </span>
          ) : upright.length ? (
            <span className="wk-chip warn" title={upright.map((p) => `${p.name}: ${p.fit.text}`).join('\n')}>
              <TriangleAlert size={12} /> {upright.length} only upright
            </span>
          ) : (
            <span className="wk-chip ok">
              <CircleCheck size={12} /> Every part fits
            </span>
          ))}
        {entry.calibrations.map((c) => (
          <span key={c.material} className={`wk-chip ${c.source === 'measured' ? 'ok' : 'agent'}`} title={`${c.note ? `${c.note}\n` : ''}${calibrationNote(machine, c)}`}>
            <Ruler size={12} /> {c.material} · {c.source === 'measured' ? 'measured' : 'estimated'}
          </span>
        ))}
        {uncalibrated.map((m) => (
          <button key={m} className="wk-chip action" title="Holes print smaller than drawn; by how much is not known yet. Print the gauge and measure it." onClick={() => open({ machine: machine.id, tab: 'calibration' })}>
            <Ruler size={12} /> Calibrate {m}
          </button>
        ))}
      </span>
      <button className="btn sm ghost" onClick={() => open({ machine: machine.id })}>
        Workshop…
      </button>
      {big.map((p) => (
        <div key={p.moduleId} className="wk-bar-line bad" title={p.fit.text}>
          <TriangleAlert size={13} />
          <span>
            <b>{p.name}</b> does not fit: {p.fit.text}
          </span>
        </div>
      ))}
      {upright.map((p) => (
        <div key={p.moduleId} className="wk-bar-line warn" title={p.fit.text}>
          <TriangleAlert size={13} />
          <span>
            <b>{p.name}</b> — {p.fit.text}
          </span>
        </div>
      ))}
      {entry.unknownMaterials.length > 0 && (
        <div className="wk-bar-line warn">
          <TriangleAlert size={13} />
          <span>
            {machine.name} is not set up for {entry.unknownMaterials.join(', ')}.
          </span>
        </div>
      )}
    </div>
  );
}
