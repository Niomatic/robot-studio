import type { ReactNode } from 'react';
import type { Vec2 } from '@core/types';
import './drc.css';

/**
 * A rule broken, said where it is (brief 165): a warning triangle with "!" — red for an error, amber for a warning — the same
 * size on screen at every zoom. Used on the copper a violation names, and for the board's own quick checks.
 */
export function WarningSign({ at, scale, tone, size = 16, children }: { at: Vec2; scale: number; tone: 'err' | 'warn'; size?: number; children?: ReactNode }) {
  const s = size / 2;
  return <g className={'pcb-warning-sign ' + tone} transform={`translate(${at[0]},${at[1]}) scale(${1 / Math.max(scale, .01)})`}>
    <path d={`M0,${-s} L${s * 1.1},${s * .85} L${-s * 1.1},${s * .85} Z`} strokeWidth={1.6} strokeLinejoin="round" />
    <path className="pcb-warning-bang" d={`M0,${-s * .38} L0,${s * .22} M0,${s * .5} L0,${s * .52}`} strokeWidth={size * .13} strokeLinecap="round" />
    {children}
  </g>;
}
