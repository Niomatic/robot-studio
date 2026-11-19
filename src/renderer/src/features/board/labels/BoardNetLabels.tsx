import { memo } from 'react';
import type { PcbPad } from '@core/pcb';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { PcbViewSettings } from '@core/pcbView';
import type { Project } from '@core/types';
import { focusLayerOf, muted, padMuted, singleLayerOf, viaMuted } from '../layers/layerView';
import { fitText, padBox, segmentLabel } from './netLabelModel';
import { NET_NAME_PX } from '@core/settings';
import { useSetting } from '@/state/settings';

interface Props { project: Project; pads: PcbPad[]; view: PcbViewSettings; scale: number }

/**
 * The net of each piece of copper written on it once the board is zoomed in far enough to read it (brief 165): inside a pad
 * — with its number above when pad numbers are asked for —, inside a via, along a track. White, with a dark rim, so it reads
 * on copper, on a hole and on the board alike. What single layer mode greys, or a hidden layer hides, is not labelled.
 */
export const BoardNetLabels = memo(function BoardNetLabels({ project, pads, view, scale }: Props) {
  // Out of single layer mode, the names on a layer that is not the current one are faded with it (brief 167).
  // From how many screen pixels a name is written is the person's setting (brief 177): never, early, readable, large only.
  const readable = NET_NAME_PX[useSetting('pcb.netNames')];
  const k = Math.max(scale, .01), pcb = project.pcb, single = singleLayerOf(view), focus = single ? null : focusLayerOf(view);
  const name = (id: string | undefined) => id ? project.nets.find((net) => net.id === id)?.name : undefined;
  const shown = pcbConfiguration(pcb).copperLayers.filter((layer) => view.showCopper && !view.hiddenLayers.includes(layer));
  const focused = (netId?: string) => view.focusedNetId && netId !== view.focusedNetId ? .25 : 1;
  const faded = (other: boolean) => other ? .35 : 1;
  const rim = (size: number) => ({ strokeWidth: size * .2 });
  return <g className="pcb-net-labels" pointerEvents="none">
    {shown.length > 0 && pads.map((pad) => {
      const net = pad.net, number = view.showPadLabels ? pad.number : '';
      if (!net && !number || padMuted(single, pad) || pad.drill === 0 && !shown.includes(pad.side)) return null;
      const [w, h] = padBox(pad), text = net ?? number, size = fitText(text, w, h, number && net ? .3 : .42);
      if (size * k < readable) return null;
      const small = number && net ? Math.min(size, h * .26) : 0;
      return <g key={pad.key} data-net-label data-net-id={pad.netId} opacity={focused(pad.netId) * faded(padMuted(focus, pad))}>
        <text x={pad.x} y={pad.y + (small ? small * .55 : 0)} fontSize={size} {...rim(size)}>{text}</text>
        {small > 0 && small * k >= readable && <text x={pad.x} y={pad.y - size * .62} fontSize={small} {...rim(small)}>{number}</text>}
      </g>;
    })}
    {shown.length > 0 && !viaMuted(single) && pcb.vias.map((via) => {
      const net = name(via.netId); if (!net) return null;
      const size = fitText(net, via.diameter, via.diameter, .3);
      return size * k < readable ? null : <text key={via.id} data-net-label data-net-id={via.netId} x={via.at[0]} y={via.at[1]} fontSize={size} opacity={focused(via.netId) * faded(viaMuted(focus))} {...rim(size)}>{net}</text>;
    })}
    {pcb.traces.filter((trace) => shown.includes(trace.layer) && !muted(single, trace.layer)).flatMap((trace) => {
      const net = name(trace.netId); if (!net) return [];
      return trace.points.slice(1).map((end, i) => {
        const label = segmentLabel(trace.points[i], end, trace.width, net, k, readable);
        return label && <text key={`${trace.id}:${i}`} data-net-label data-net-id={trace.netId} transform={`translate(${label.at[0]},${label.at[1]}) rotate(${label.angle})`} fontSize={label.size} opacity={focused(trace.netId) * faded(muted(focus, trace.layer))} {...rim(label.size)}>{net}</text>;
      });
    })}
  </g>;
});
