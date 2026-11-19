import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { PcbZoneFill } from '@core/pcbZones';
import { polygonPath } from './boardZoneDraft';
import { boardLayerColor } from './layerPresentation';

interface Props { fill: PcbZoneFill | null; layer: PcbCopperLayer; opacity(netId: string): number }

/** KiCad's teardrops on one layer: solid copper like the tracks they widen, drawn under them. */
export function BoardTeardrops({ fill, layer, opacity }: Props) {
  return <>{fill?.teardrops?.filter((entry) => entry.layer === layer).map((entry) => <path key={entry.netId} className="pcb-teardrop" data-teardrop-net={entry.netId} data-net-id={entry.netId} data-copper-layer={layer} d={entry.polygons.map(polygonPath).join(' ')} fillRule="evenodd" style={{ fill: boardLayerColor(layer), opacity: opacity(entry.netId) }} pointerEvents="none" />)}</>;
}
