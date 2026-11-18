import { memo } from 'react';
import type { PcbPad } from '@core/pcb';
import type { PcbMaskSettings } from '@core/pcbGraphics';
import type { PcbVia } from '@core/types';
import { graphicLayerColor } from './graphicsModel';

interface Props { pads: PcbPad[]; vias: PcbVia[]; mask: PcbMaskSettings; side: 'top' | 'bottom' }

/**
 * Where a side's solder mask is open over the copper (brief 163), drawn while that mask is the layer shown alone: every pad
 * of the side — its own expansion, or the board's — unless it is covered, and the vias when they are not tented. A drawn
 * opening (a mask graphic) is the silkscreen and mask artwork's.
 */
export const BoardMaskOpenings = memo(function BoardMaskOpenings({ pads, vias, mask, side }: Props) {
  const color = graphicLayerColor(`${side}-mask`);
  const style = { fill: color, fillOpacity: .5, stroke: color, strokeWidth: .05 };
  return <g className="pcb-mask-openings" data-mask-openings={side} pointerEvents="none">
    {pads.filter((pad) => (pad.drill > 0 || pad.side === side) && pad.mask !== false).map((pad) => {
      const grow = typeof pad.mask === 'number' ? pad.mask : mask.expansion, [w, h] = [pad.size[0] + 2 * grow, pad.size[1] + 2 * grow];
      const round = pad.shape === 'oval' ? Math.min(w, h) / 2 : (pad.corner ?? 0) * Math.min(...pad.size) + grow;
      return <g key={pad.key} transform={`translate(${pad.x},${pad.y}) rotate(${-pad.rotation})`}>
        {pad.shape === 'circle' ? <circle r={w / 2} {...style} /> : <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.max(0, round)} {...style} />}
      </g>;
    })}
    {!mask.tentVias && vias.map((via) => <circle key={via.id} cx={via.at[0]} cy={via.at[1]} r={via.diameter / 2 + mask.expansion} {...style} />)}
  </g>;
});
