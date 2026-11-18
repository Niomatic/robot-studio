import { silkTextLength, uprightMark, type PcbSilkMark } from '@core/pcbFootprint';
import type { PcbPlacement } from '@core/types';

/** The transform from a footprint's frame (+Y up) onto the board's (+Y down), as padPosition places its pads; a bottom part mirrored. */
export const placementTransform = (pl: Pick<PcbPlacement, 'x' | 'y' | 'rotation' | 'side'>): string => `translate(${pl.x},${pl.y}) rotate(${-pl.rotation}) scale(${pl.side === 'bottom' ? -1 : 1},-1)`;

/**
 * A footprint's silkscreen marks (brief 168) — its pin names, polarity, pin-1 mark and name — in its own frame, +Y up: the group
 * around it turns that frame onto the drawing. A text is drawn as long as KiCad's stroke font writes it; on a bottom part it reads
 * mirrored from above, as it is printed.
 */
export function SilkMarks({ marks, placement, className }: { marks: PcbSilkMark[]; placement?: Pick<PcbPlacement, 'rotation' | 'side'>; className?: string }) {
  // On a placed part, as KiCad prints it: no text upside down.
  return <g className={className} pointerEvents="none">{marks.map((raw, i) => {
    const mark = placement ? uprightMark(raw, placement) : raw;
    switch (mark.kind) {
      case 'text': return <text key={i} transform={`translate(${mark.at[0]},${mark.at[1]}) rotate(${mark.rotation ?? 0}) scale(1,-1)`} fontSize={mark.size / .7} textLength={silkTextLength(mark)} lengthAdjust="spacingAndGlyphs" textAnchor={mark.align === 'left' ? 'start' : mark.align === 'right' ? 'end' : 'middle'} dominantBaseline="central">{mark.text}</text>;
      case 'fill': return <polygon key={i} points={mark.points.map((point) => point.join(',')).join(' ')} />;
      case 'dot': return <circle key={i} cx={mark.at[0]} cy={mark.at[1]} r={mark.radius} />;
    }
  })}</g>;
}
