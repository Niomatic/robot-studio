import { useId } from 'react';
import { holePresetSizes, resolveHolePreset } from '@core/holeStandards';
import { holeSeatDepth } from '@core/solid';
import { threadInfo } from '../HoleEditor';
import type { WizardFeature } from './types';

const mm = (value: number) => Number(value.toFixed(3));
const holeTitles = { clearance: 'Clearance hole', counterbore: 'Counterbore', countersink: 'Countersink', tapped: 'Tapped hole', drilled: 'Drilled hole' };

function DiameterLine({ radius, y }: { radius: number; y: number }) {
  const left = 105 - radius, right = 105 + radius;
  return <path className="wizard-dimension-line" d={`M${left} ${y - 3}v6m0 -3h${radius * 2}m0 -3v6m-4 -5 4 2-4 2M${left + 4} ${y - 2}l-4 2 4 2`} />;
}

export function WizardSection({ value }: { value: WizardFeature }) {
  const hatch = useId();
  const external = value.op === 'externalThread';
  const profile = external ? undefined : value.profile;
  const threadName = external ? value.thread : profile?.type === 'tapped' ? profile.thread : undefined;
  const thread = threadName ? threadInfo(threadName) : null;
  const seat = profile && profile.type !== 'tapped' ? profile : undefined;
  const bore = external ? thread?.nominal ?? 3 : profile?.type === 'tapped' && profile.representation && thread ? thread.tap_drill : value.diameter;
  const largest = Math.max(bore, seat?.diameter ?? thread?.nominal ?? bore, 0.001);
  const r = 36 * bore / largest, rim = 36 * (seat?.diameter ?? bore) / largest;
  const cx = 105, top = 18, bottom = 92;
  const blind = !external && value.depth !== undefined;
  const floor = blind ? bottom - 13 : bottom + 1;
  const threadDepth = profile?.type === 'tapped' ? profile.depth : undefined;
  const drilledDepth = external ? undefined : value.depth;
  const threadFraction = threadDepth === undefined ? 1 : drilledDepth === undefined ? .75 : Math.min(1, threadDepth / drilledDepth);
  const threadSpan = (floor - top - 3) * threadFraction;
  const threadMarks = Math.max(1, Math.round(threadSpan / 8));
  const halfMark = threadSpan / (2 * threadMarks);
  const seatZ = seat ? Math.max(23, Math.min(floor - 7, top + holeSeatDepth(bore, seat) * 58 / largest)) : top;
  function wall(sign: number) {
    const x = cx + sign * r, outer = cx + sign * rim;
    return `M${outer} ${top} ${seat?.type === 'counterbore' ? `V${seatZ}H${x}` : `L${x} ${seatZ}`}V${floor}`;
  }
  const title = external ? 'External thread' : holeTitles[value.preset?.kind ?? profile?.type ?? 'drilled'];
  const holePreset = external ? undefined : value.preset;
  const standard = external ? (holePresetSizes('tapped').includes(value.thread) ? 'ISO 261' : 'Metric thread')
    : holePreset ? resolveHolePreset(holePreset).standard : 'Custom dimensions';
  const label = threadName ?? holePreset?.size;
  return <figure className="wizard-section">
    <figcaption><strong>{title}</strong><span>{standard}</span></figcaption>
    <svg viewBox="0 0 210 104" role="img" aria-label={`${title} cross-section`}>
      <defs><pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1 1l2-2M0 7l7-7m-1 8 2-2" className="wizard-hatch" /></pattern></defs>
      {external ? <>
        <path d="M69 18h72v74H69z" className="wizard-stock" /><path d="M69 18h72v74H69z" fill={`url(#${hatch})`} />
        <path d="M69 89V18h72v71" className="wizard-edge" />
        {[1, -1].map((side) => <path key={side} className="wizard-tool-edge" d={`M${cx + side * 36} 21 ` + Array.from({ length: 6 }, () => `l${-side * 5} 4 ${side * 5} 4`).join(' ')} />)}
        <path d="M151 19h8m-8 50h8m-4 0V19m-2 4 2-4 2 4m-4 42 2 4 2-4" className="wizard-dimension-line" />
        <DiameterLine radius={36} y={11} />
      </> : <>
        {blind && <><rect x="32" y={floor} width="146" height={bottom - floor} className="wizard-stock" />
          <rect x="32" y={floor} width="146" height={bottom - floor} fill={`url(#${hatch})`} /></>}
        {[-1, 1].map((side) => <g key={side}>
          <path d={wall(side) + ` H${cx + side * 73} V${top} Z`} className="wizard-stock" />
          <path d={wall(side) + ` H${cx + side * 73} V${top} Z`} fill={`url(#${hatch})`} />
          <path className="wizard-tool-edge" d={wall(side)} />
          {thread && <path className="wizard-thread-flank" d={`M${cx + side * r} ${top + 2} ` + Array.from({ length: threadMarks }, () => `l${side * 4} ${halfMark} ${-side * 4} ${halfMark}`).join(' ')} />}
        </g>)}
        {blind && <path d={`M${cx - r} ${floor}h${2 * r}`} className="wizard-tool-edge" />}
        <DiameterLine radius={rim} y={11} />
        {seat && <DiameterLine radius={r} y={floor - 8} />}
      </>}
      <path d="M105 9v90" className="wizard-axis" />
    </svg>
    <div className="wizard-section-data">
      {label && <span>{label}</span>}
      <span>{external ? `Ø${mm(bore)} shaft` : `Ø${mm(bore)} bore`}</span>
      {seat && <span>{`Ø${mm(seat.diameter)} × ${seat.type === 'counterbore' ? mm(seat.depth) + ' mm' : mm(seat.angle) + '°'} seat`}</span>}
      {thread && <span>{mm(thread.pitch)} mm pitch</span>}
      {drilledDepth !== undefined && <span>{mm(drilledDepth)} mm drilled</span>}
      {threadDepth !== undefined && <span>{mm(threadDepth)} mm threaded</span>}
      {external && <span>{mm(value.length)} mm long</span>}
    </div>
  </figure>;
}
