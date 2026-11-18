import type { PcbPolygon, PcbZoneConnection } from '@core/pcbZones';
import { polygonPath } from '../boardZoneDraft';
import { polygonsFrame } from './regionModel';

/**
 * Pictures of a region (brief 158): its outline to scale with the copper KiCad filled it with, and how it meets a pad
 * — the clearance to foreign copper, the thermal gap and its spokes — drawn with the values that are set.
 */

interface RegionPictureProps { outline: PcbPolygon; copper: PcbPolygon[]; board: { width: number; height: number }; color: string; stale: boolean; keepout?: boolean }

export function RegionPicture({ outline, copper, board, color, stale, keepout = false }: RegionPictureProps) {
  const [x, y, w, h] = polygonsFrame([outline]);
  const stroke = Math.max(w, h) / 220;
  return <svg className="pcbd-art pcbr-region" viewBox={`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={keepout ? 'The keepout on the board' : 'The region and its copper'}>
    <defs><pattern id="pcbr-hatch" patternUnits="userSpaceOnUse" width={stroke * 6} height={stroke * 6} patternTransform="rotate(45)"><line x1={0} y1={0} x2={0} y2={stroke * 6} stroke={color} strokeWidth={stroke * 1.4} strokeOpacity={.5} /></pattern></defs>
    <rect className="pcbd-board" x={0} y={0} width={board.width} height={board.height} strokeWidth={stroke} />
    {copper.map((polygon, i) => <path key={i} d={polygonPath(polygon)} fill={color} fillOpacity={stale ? .3 : .55} fillRule="evenodd" />)}
    {(stale || keepout) && copper.concat(keepout ? [outline] : []).map((polygon, i) => <path key={'h' + i} d={polygonPath(polygon)} fill="url(#pcbr-hatch)" fillRule="evenodd" />)}
    <path d={polygonPath(outline)} fill="none" stroke={color} strokeWidth={stroke * 1.6} strokeDasharray={copper.length && !keepout ? undefined : `${stroke * 6} ${stroke * 4}`} fillRule="evenodd" />
  </svg>;
}

interface ConnectionProps { connection: PcbZoneConnection; clearance: number; thermalGap: number; spokeWidth: number; color: string; label(mm: number): string }

/** A pad in the pour and a foreign track beside it: how far the pour keeps from each, and the spokes that join the pad. */
export function ConnectionPicture({ connection, clearance, thermalGap, spokeWidth, color, label }: ConnectionProps) {
  // A drawing, not a scale plan: the gaps grow with their values within what reads well; the values are written out.
  const px = (mm: number, min: number, max: number) => Math.min(max, Math.max(min, mm * 26));
  const cl = px(clearance, 5, 18), gap = px(thermalGap, 5, 18), spoke = px(spokeWidth, 3, 12);
  const pads: { x: number; tht: boolean }[] = connection === 'thermal-tht' ? [{ x: 105, tht: true }, { x: 235, tht: false }] : [{ x: 170, tht: true }];
  const joined = (tht: boolean) => connection === 'solid' || connection === 'thermal-tht' && !tht ? 'solid' : connection === 'none' ? 'none' : 'thermal';
  const padY = 58, size = 34, trackY = 112, trackH = 12, relief = connection === 'thermal' || connection === 'thermal-tht';
  return <svg className="pcbd-art pcbr-connection" viewBox="0 0 340 196" role="img" aria-label="How the pour meets a pad">
    <rect x={14} y={14} width={312} height={130} rx={8} fill={color} fillOpacity={.42} />
    {/* a foreign track, and the clearance the pour keeps from it */}
    <rect x={14} y={trackY - cl} width={312} height={trackH + 2 * cl} fill="var(--pcb-canvas)" />
    <rect x={14} y={trackY} width={312} height={trackH} rx={6} fill="var(--copper-top)" opacity={.85} />
    {pads.map((pad) => {
      const kind = joined(pad.tht), ring = kind === 'thermal' ? gap : kind === 'none' ? cl : 0;
      return <g key={pad.x}>
        {ring > 0 && <rect x={pad.x - size / 2 - ring} y={padY - size / 2 - ring} width={size + 2 * ring} height={size + 2 * ring} rx={pad.tht ? size / 2 + ring : 5} fill="var(--pcb-canvas)" />}
        {kind === 'thermal' && [0, 90, 180, 270].map((angle) => <rect key={angle} x={pad.x - spoke / 2} y={padY - size / 2 - gap - 1} width={spoke} height={gap + 2} fill={color} transform={`rotate(${angle} ${pad.x} ${padY})`} />)}
        <rect x={pad.x - size / 2} y={padY - size / 2} width={size} height={size} rx={pad.tht ? size / 2 : 4} fill="var(--copper-top)" />
        {pad.tht && <circle cx={pad.x} cy={padY} r={7} fill="var(--pcb-canvas)" />}
        {connection === 'thermal-tht' && <text className="pcbd-label" x={pad.x} y={padY - size / 2 - 22} textAnchor="middle">{pad.tht ? 'through-hole' : 'surface-mount'}</text>}
      </g>;
    })}
    {/* the values, outside the drawing, each with a leader to what it measures */}
    <path className="pcbd-dim" d={`M300 ${trackY - cl / 2} H318 V166 H306`} />
    <text className="pcbd-label" x={302} y={170} textAnchor="end">clearance {label(clearance)}</text>
    {relief && <><path className="pcbd-dim" d={`M${pads[0].x + size / 2 + gap / 2} ${padY} H${pads[0].x + size / 2 + 26} V178`} /><text className="pcbd-label" x={pads[0].x + size / 2 + 26} y={190} textAnchor="middle">gap {label(thermalGap)} · spoke {label(spokeWidth)}</text></>}
    {!relief && <text className="pcbd-label" x={20} y={190}>{connection === 'none' ? `no connection · clearance ${label(clearance)} round every pad` : 'joined solid all round'}</text>}
  </svg>;
}

/** A small picture of each way a pour meets a pad, for the choice between them. */
export function ConnectionIcon({ connection }: { connection: PcbZoneConnection }) {
  const spokes = <>{[0, 90, 180, 270].map((angle) => <rect key={angle} x={13} y={3} width={2} height={6} transform={`rotate(${angle} 14 14)`} fill="currentColor" />)}</>;
  return <svg width={28} height={28} viewBox="0 0 28 28" aria-hidden="true">
    <rect x={1} y={1} width={26} height={26} rx={4} fill="currentColor" opacity={.28} />
    {connection !== 'solid' && <circle cx={14} cy={14} r={connection === 'none' ? 10 : 9.5} fill="var(--bg-1)" />}
    {(connection === 'thermal' || connection === 'thermal-tht') && spokes}
    <circle cx={14} cy={14} r={6} fill="var(--copper-top)" />
    {connection === 'thermal-tht' && <circle cx={14} cy={14} r={2.4} fill="var(--bg-1)" />}
  </svg>;
}
