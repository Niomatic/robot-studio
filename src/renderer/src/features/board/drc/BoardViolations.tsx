import { memo, useMemo, type MouseEvent } from 'react';
import { drcMeasure, drcRule, type PcbDrcViolation } from '@core/pcbDrc';
import type { PcbPad } from '@core/pcb';
import type { Project, Vec2 } from '@core/types';
import { violationCopper } from '@core/pcbDrcCopper';
import { violationSpot } from './drcOverlayModel';
import { WarningSign } from './WarningSign';
import './drc.css';

interface Props { project: Project; pads: PcbPad[]; violations: PcbDrcViolation[]; selected: string | null; scale: number; pick(id: string): void }

const line = (points: Vec2[]) => points.map((point) => point.join(',')).join(' ');
const tone = (violation: PcbDrcViolation) => violation.severity === 'error' ? 'err' : 'warn';

/**
 * The rule check on the board (brief 158): every track, via and pad a violation names is marked where it lies — a halo
 * in the colour of its severity, the copper itself filled with a white hatch and a warning sign on a pad or via (brief 165)
 * — an unconnected pair is joined by a broken red line, and each violation has a warning sign where its items come closest,
 * which picks it. The picked one says what is wrong beside its sign.
 */
export const BoardViolations = memo(function BoardViolations({ project, pads, violations, selected, scale, pick }: Props) {
  const k = Math.max(scale, .01), px = (value: number) => value / k;
  const click = (event: MouseEvent, id: string) => { event.stopPropagation(); pick(id); };
  // What each violation names and where its mark goes are worked out once per check and board, not per zoom.
  const placed = useMemo(() => violations.map((violation) => { const copper = violationCopper(project, pads, violation); return { violation, copper, at: violationSpot(project, pads, violation, copper) }; }), [project, pads, violations]);
  return <g className="pcb-drc-overlay">
    <defs>
      {/* The copper a rule is broken on, filled: white stripes, so it reads on red, blue and gold copper alike (brief 165). */}
      <pattern id="pcb-drc-fill" patternUnits="userSpaceOnUse" width={px(4)} height={px(4)} patternTransform="rotate(45)"><rect width={px(4)} height={px(4)} fill="#000" fillOpacity={.35} /><line x1={0} y1={0} x2={0} y2={px(4)} stroke="#fff" strokeWidth={px(1.6)} /></pattern>
      {(['err', 'warn'] as const).map((name) => { const paint = name === 'err' ? 'var(--pcb-violation)' : 'var(--warn)'; return <pattern key={name} id={`pcb-drc-hatch-${name}`} patternUnits="userSpaceOnUse" width={px(5)} height={px(5)} patternTransform="rotate(45)"><rect width={px(5)} height={px(5)} fill={paint} fillOpacity={.25} /><line x1={0} y1={0} x2={0} y2={px(5)} stroke={paint} strokeWidth={px(2)} /></pattern>; })}
    </defs>
    {placed.map(({ violation, copper, at }) => {
      const name = tone(violation), on = violation.id === selected;
      // The copper is marked in the violation colour (an error) or amber (a warning); the mark keeps its severity's colour.
      const color = `var(--${name})`, paint = name === 'err' ? 'var(--pcb-violation)' : 'var(--warn)', hatch = `url(#pcb-drc-hatch-${name})`;
      const unconnected = violation.rule === 'unconnected_items';
      const measure = drcMeasure(violation.message);
      return <g key={violation.id} className={'pcb-drc-violation ' + name + (on ? ' on' : '')} data-violation={violation.id}>
        {copper.traces.map((id) => { const trace = project.pcb.traces.find((item) => item.id === id); return trace && <g key={id} pointerEvents="none"><polyline points={line(trace.points)} fill="none" stroke={paint} strokeOpacity={on ? .55 : .38} strokeWidth={trace.width + px(on ? 12 : 8)} strokeLinecap="round" strokeLinejoin="round" /><polyline points={line(trace.points)} fill="none" stroke="url(#pcb-drc-fill)" strokeWidth={trace.width} strokeLinecap="round" strokeLinejoin="round" /></g>; })}
        {copper.vias.map((id) => { const via = project.pcb.vias.find((item) => item.id === id); return via && <g key={id} pointerEvents="none"><circle cx={via.at[0]} cy={via.at[1]} r={via.diameter / 2 + px(3)} fill={hatch} stroke={paint} strokeWidth={px(2)} /><circle cx={via.at[0]} cy={via.at[1]} r={via.diameter / 2} fill="url(#pcb-drc-fill)" stroke="#fff" strokeWidth={px(1.2)} /><WarningSign at={via.at} scale={k} tone={name} size={13} /></g>; })}
        {copper.pads.map((key) => { const pad = pads.find((item) => item.key === key); if (!pad) return null; const [w, h] = pad.size, grow = px(3); return <rect key={key} x={pad.x - w / 2 - grow} y={pad.y - h / 2 - grow} width={w + 2 * grow} height={h + 2 * grow} rx={pad.shape === 'rect' ? (pad.corner ?? 0) * Math.min(w, h) + grow : Math.min(w, h) / 2 + grow} transform={`rotate(${-pad.rotation} ${pad.x} ${pad.y})`} fill={hatch} stroke={paint} strokeWidth={px(2)} pointerEvents="none" />; })}
        {copper.pads.map((key) => { const pad = pads.find((item) => item.key === key); if (!pad) return null; const [w, h] = pad.size; return <g key={'fill:' + key} pointerEvents="none">{pad.shape === 'circle' ? <circle cx={pad.x} cy={pad.y} r={w / 2} fill="url(#pcb-drc-fill)" stroke="#fff" strokeWidth={px(1.2)} /> : <rect x={pad.x - w / 2} y={pad.y - h / 2} width={w} height={h} rx={pad.shape === 'oval' ? Math.min(w, h) / 2 : (pad.corner ?? 0) * Math.min(w, h)} transform={`rotate(${-pad.rotation} ${pad.x} ${pad.y})`} fill="url(#pcb-drc-fill)" stroke="#fff" strokeWidth={px(1.2)} />}<WarningSign at={[pad.x, pad.y]} scale={k} tone={name} size={13} /></g>; })}
        {unconnected && violation.items.length >= 2 && <line x1={violation.items[0].at[0]} y1={violation.items[0].at[1]} x2={violation.items[1].at[0]} y2={violation.items[1].at[1]} stroke={color} strokeWidth={px(on ? 2.4 : 1.6)} strokeDasharray={`${px(6)} ${px(4)}`} pointerEvents="none" />}
        <g className="pcb-drc-mark" transform={`translate(${at[0]},${at[1]}) scale(${1 / k})`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => click(event, violation.id)}>
          {on && <circle className="pcb-drc-pulse" r={16} fill="none" stroke={color} strokeWidth={2} />}
          <WarningSign at={[0, 0]} scale={1} tone={name} size={on ? 24 : 20} />
          <title>{`${drcRule(violation.rule).label}: ${violation.message}`}</title>
          {on && <g transform="translate(16,-10)" pointerEvents="none"><rect className="pcb-drc-label-box" x={0} y={-8} width={Math.max(drcRule(violation.rule).label.length, (measure ?? '').length) * 6.4 + 16} height={measure ? 34 : 20} rx={4} /><text className="pcb-drc-label" x={8} y={6}>{drcRule(violation.rule).label}</text>{measure && <text className="pcb-drc-label measure" x={8} y={20}>{measure}</text>}</g>}
        </g>
      </g>;
    })}
  </g>;
});
