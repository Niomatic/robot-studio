import { Check, CornerUpLeft, X } from 'lucide-react';
import { pcbGraphicLayerName } from '@core/pcbGraphics';
import type { PcbViewSettings } from '@core/pcbView';
import { drawingHint, GRAPHIC_KIND_NAME } from './graphicsModel';
import type { BoardGraphicsController } from './useBoardGraphics';

/** What drawing a graphic asks for next, over the board, with its way back and out (as the region drawing bar). */
export function BoardGraphicsDrawingBar({ graphics, view }: { graphics: BoardGraphicsController; view: PcbViewSettings }) {
  const tool = graphics.tool;
  if (!tool) return null;
  const many = tool === 'line' || tool === 'polygon', enough = graphics.points.length >= (tool === 'line' ? 2 : 3);
  return <div className="pcb-zone-drawing-bar" role="toolbar" aria-label="Silkscreen and mask drawing">
    <span><b>{GRAPHIC_KIND_NAME[tool]}</b> · {pcbGraphicLayerName(view.graphicLayer)} · {drawingHint(tool, graphics.points.length)}</span>
    {many && <button className="btn sm" disabled={!graphics.points.length || graphics.saving} onClick={graphics.back} title="Remove the last point (Backspace)"><CornerUpLeft size={12} /></button>}
    {many && <button className="btn sm" disabled={!enough || graphics.saving} onClick={graphics.finish} title="Finish (Enter)"><Check size={12} />{graphics.saving ? 'Saving…' : 'Finish'}</button>}
    <button className="btn sm" disabled={graphics.saving} onClick={graphics.cancel} title="Stop drawing (Esc)"><X size={12} />Cancel</button>
  </div>;
}
