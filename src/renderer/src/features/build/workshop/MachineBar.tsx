import { CircleCheck, Ruler, TriangleAlert } from 'lucide-react';
import type { ShopMachine } from '@core/build';
import { SHOP_INFO } from '@core/shops';
import { coreOf, orcaCompensation, orcaCompensationText, xyCompensation, xyCompensationText } from '@core/slicing';
import { calibrationText, compensation } from '@core/workshop';
import { request, useApp } from '@/state/store';
import { MACHINE_ICON, sizeLine } from './WorkshopDialog';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}`;

/**
 * The machine a shop's parts are made on (brief 174), under the shop's head in the Make sheet: which one, what
 * it holds, whether every part fits it, and — for a printer — what its calibration tells the slicer. Without a
 * machine it says so, and leads to the workshop.
 */
export function MachineBar({ entry, materials }: { entry: ShopMachine; materials: string[] }) {
  const open = useApp((s) => s.setWorkshopDialog);
  const { machine, choices, parts, shop } = entry;
  if (!machine) {
    return (
      <div className="wk-bar none">
        <TriangleAlert size={14} />
        <span>No machine is set up for {SHOP_INFO[shop].label.toLowerCase()} in your workshop, so nothing checks whether these parts fit one.</span>
        <button className="btn sm" onClick={() => open({})}>
          Set up the workshop…
        </button>
      </div>
    );
  }
  const Icon = MACHINE_ICON[machine.kind];
  const big = parts.filter((p) => p.fit.fits === 'no');
  const upright = parts.filter((p) => p.fit.fits === 'upright');
  const uncalibrated = machine.kind === 'printer' ? materials.filter((m) => !entry.calibrations.some((c) => c.material.toLowerCase() === m.toLowerCase())) : [];
  return (
    <div className="wk-bar">
      <Icon size={14} />
      <span>Made on</span>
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
      <span>
        {sizeLine(machine)}
        {machine.nozzle_mm ? ` · ${machine.nozzle_mm} mm nozzle` : ''}
        {machine.kerf_mm ? ` · kerf ${machine.kerf_mm} mm` : ''}
      </span>
      {parts.length > 0 && !big.length && !upright.length && (
        <span className="bd-tag ok">
          <CircleCheck size={11} style={{ marginRight: 4 }} /> every part fits
        </span>
      )}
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
          {machine.name} is not set up for {entry.unknownMaterials.join(', ')}.
        </div>
      )}
      {entry.calibrations.map((c) => {
        const { hole_mm, outside_mm } = compensation(c);
        // A printer sliced with OrcaSlicer's profiles: a number for holes and one for outsides, both met.
        if (machine.slicer && coreOf(machine.slicer) === 'orcaslicer') {
          return (
            <div key={c.material} className="wk-bar-line" title={c.note}>
              <Ruler size={13} />
              <span>
                <b>{c.material}</b> {calibrationText(c)} — sliced with {orcaCompensationText(orcaCompensation(compensation(c)))}.
              </span>
            </div>
          );
        }
        // One sliced with PrusaSlicer's: what its calibration comes to there, where one number serves both.
        if (machine.slicer) {
          return (
            <div key={c.material} className="wk-bar-line" title={c.note}>
              <Ruler size={13} />
              <span>
                <b>{c.material}</b> {calibrationText(c)} — sliced with {xyCompensationText(xyCompensation(compensation(c)))}.
              </span>
            </div>
          );
        }
        return (
          <div key={c.material} className="wk-bar-line" title={c.note}>
            <Ruler size={13} />
            <b>{c.material}</b> {calibrationText(c)} — tell the slicer:
            {hole_mm !== undefined && <span className="bd-tag accent">holes {signed(hole_mm)} mm</span>}
            {outside_mm !== undefined && <span className="bd-tag accent">outsides {signed(outside_mm)} mm</span>}
          </div>
        );
      })}
      {uncalibrated.length > 0 && (
        <div className="wk-bar-line">
          <Ruler size={13} />
          Not calibrated for {uncalibrated.join(', ')}: holes print smaller than drawn, by how much is not known yet.
          <button className="bd-link" onClick={() => open({ machine: machine.id, tab: 'calibration' })}>
            Print the gauge and measure it
          </button>
        </div>
      )}
    </div>
  );
}
