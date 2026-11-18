import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Command } from '@core/commands';
import { normalizePcbGraphic, type PcbGraphic, type PcbMaskSettings } from '@core/pcbGraphics';
import type { PcbViewSettings } from '@core/pcbView';
import { pcbConfiguration, type PcbMaskColor } from '@core/pcbConfiguration';
import type { Project, Vec2 } from '@core/types';
import { dispatch } from '@/state/store';
import { CLICKS_TO_FINISH, draftGraphic, nextGraphicId } from './graphicsModel';

/**
 * The silkscreen and the mask in the window (brief 155): a tool draws a graphic from clicks on the board, Select picks
 * one and drags it, the panel edits it. Every change is one guarded command — one Undo step — as an agent's is.
 */
export function useBoardGraphics(project: Project, boardId: string, view: PcbViewSettings, changeView: (patch: Partial<PcbViewSettings>) => void) {
  const pcb = project.pcb, tool = view.graphicTool, layer = view.graphicLayer;
  const [points, setPoints] = useState<Vec2[]>([]), [text, setText] = useState({ text: 'TEXT', height: 1.2 });
  const [drag, setDrag] = useState<{ id: string; from: Vec2; delta: Vec2; pointer: number } | null>(null);
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), busy = useRef(false);
  const selected = pcb.graphics?.find((item) => item.id === view.selectedGraphic) ?? null;
  const scope = { projectId: project.id, boardId };
  // A graphic added from the right-click starts at the point that was clicked (brief 159).
  const first = useRef<Vec2 | null>(null);
  useEffect(() => { const at = first.current; first.current = null; setPoints(at && tool ? [at] : []); if (tool) setError(''); }, [tool, layer]);

  const run = async (command: Command): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true; setSaving(true);
    try { const done = !!await dispatch(command); if (done) setError(''); return done; }
    finally { busy.current = false; setSaving(false); }
  };
  const id = tool ? nextGraphicId(pcb, tool, layer) : '';
  const commit = async (graphic: PcbGraphic) => {
    try { normalizePcbGraphic(graphic, pcb); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); return; }
    if (await run({ type: 'pcb.graphic.set', ...scope, graphic, expected: null })) { setPoints([]); changeView({ graphicTool: null, selectedGraphic: graphic.id }); }
  };
  const finish = () => {
    if (!tool || saving) return;
    const enough = tool === 'line' ? points.length >= 2 : tool === 'polygon' ? points.length >= 3 : false;
    const graphic = enough && draftGraphic(id, tool, layer, points, null, text);
    if (graphic) void commit(graphic);
  };

  return {
    selected, tool, points, text, setText, saving, error, drag,
    drawing: !!tool,
    /** What is being drawn, with the pointer: the preview on the board. */
    preview: (cursor: Vec2 | null) => tool ? draftGraphic(id, tool, layer, points, cursor, text) : null,
    /** Starts a tool on the layer chosen, or on another (`on`), as the Add menu asks. */
    start: (kind: NonNullable<PcbViewSettings['graphicTool']>, on: PcbViewSettings['graphicLayer'] = layer, at?: Vec2) => {
      setError(''); first.current = at ?? null;
      changeView({ mode: '2d', graphicTool: kind, graphicLayer: on, graphicsPanel: true, selectedGraphic: null, zonesPanel: false, zoneTool: null, routingPanel: null, selectedRegion: null, hiddenGraphicLayers: view.hiddenGraphicLayers.filter((item) => item !== on) });
    },
    cancel: () => { setPoints([]); setDrag(null); if (tool) changeView({ graphicTool: null }); },
    click: (at: Vec2) => {
      if (!tool || saving) return;
      const next = [...points, at], needed = CLICKS_TO_FINISH[tool];
      if (needed && next.length >= needed) { const graphic = draftGraphic(id, tool, layer, next, null, text); if (graphic) void commit(graphic); return; }
      // A polygon closes on its first corner.
      if (tool === 'polygon' && points.length >= 3 && Math.hypot(at[0] - points[0][0], at[1] - points[0][1]) < .3) return finish();
      setPoints(next);
    },
    finish,
    back: () => setPoints((current) => current.slice(0, -1)),
    beginDrag: (event: PointerEvent, graphicId: string, at: Vec2) => {
      const graphic = pcb.graphics?.find((item) => item.id === graphicId);
      if (!graphic || graphic.locked || saving || tool || event.button !== 0) return;
      setDrag({ id: graphicId, from: at, delta: [0, 0], pointer: event.pointerId });
    },
    moveDrag: (event: PointerEvent, at: Vec2): boolean => {
      if (!drag || drag.pointer !== event.pointerId) return false;
      const delta: Vec2 = [+(at[0] - drag.from[0]).toFixed(4), +(at[1] - drag.from[1]).toFixed(4)];
      if (delta[0] !== drag.delta[0] || delta[1] !== drag.delta[1]) setDrag({ ...drag, delta });
      return true;
    },
    /** Ends a drag: true when one was under way, and a moved graphic is stored as one step. */
    endDrag: (): boolean => {
      if (!drag) return false;
      setDrag(null);
      if (drag.delta[0] || drag.delta[1]) void run({ type: 'pcb.graphic.move', ...scope, ids: [drag.id], delta: drag.delta }).then((done) => { if (!done) setError('The graphic could not move there: it has to stay on the board.'); });
      return true;
    },
    edit: (next: PcbGraphic) => {
      if (!selected) return;
      try { void run({ type: 'pcb.graphic.set', ...scope, graphic: normalizePcbGraphic(next, pcb), expected: selected }); }
      catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    },
    remove: () => { if (selected && !selected.locked) void run({ type: 'pcb.graphic.remove', ...scope, ids: [selected.id] }).then((done) => { if (done) changeView({ selectedGraphic: null }); }); },
    toggleLock: () => { if (selected) void run({ type: 'pcb.graphic.lock', ...scope, id: selected.id, locked: !selected.locked }); },
    setMask: (mask: Partial<PcbMaskSettings> | null) => void run({ type: 'pcb.mask.set', ...scope, mask }),
    /** The fabrication drawing's generated dimensions and notes, made again from the board (brief 159). */
    drawBoard: () => void run({ type: 'pcb.drawing.generate', ...scope }).then((done) => { if (done) changeView({ hiddenGraphicLayers: view.hiddenGraphicLayers.filter((item) => item !== 'drawing') }); }),
    /** The mask's colour is the board's stack-up setting (Board setup shows it too); guarded by the colour it had. */
    setMaskColor: (color: PcbMaskColor) => { const current = pcbConfiguration(pcb).stackup.solderMaskColor; if (color !== current) void run({ type: 'pcb.configure', ...scope, configuration: { stackup: { solderMaskColor: color } }, expected: { stackup: { solderMaskColor: current } } }); },
  };
}
export type BoardGraphicsController = ReturnType<typeof useBoardGraphics>;
