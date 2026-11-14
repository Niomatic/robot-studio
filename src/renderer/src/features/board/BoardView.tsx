import { CircuitBoard } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { pcbPads, ratsnest, type PcbPad } from '@core/pcb';
import type { PcbSide, Vec2 } from '@core/types';
import { dispatch, useApp, useIssues, useLookup } from '@/state/store';
import { useSheetView } from '@/ui/useSheetView';
import { BoardActions } from '@/features/board/BoardActions';
import { BoardSheet } from '@/features/board/BoardSheet';
import { BoardToolbar } from '@/features/board/BoardToolbar';
import { PartsTray } from '@/features/board/PartsTray';
import { useFootprintDrag } from '@/features/board/useFootprintDrag';
import { useRouting } from '@/features/board/useRouting';

const remembered = { x: 60, y: 60, k: 6, fitted: false };
/** Corners of hand-drawn copper land on a 0.5 mm grid. */
const snap = (v: number) => Math.round(v * 2) / 2;
/** Hand-drawn copper is this wide, mm. */
const WIDTH = 0.5;

/** The carrier board: arrange the parts, route it (automatically or by hand), check it, order it. */
export function BoardView() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const lookup = useLookup();
  const issues = useIssues();
  const { pcb } = project;

  const sheet = useSheetView(remembered, { min: 0.8, max: 60 });
  const [tool, setTool] = useState<'select' | 'route'>('select');
  const [shown, setShown] = useState<Record<PcbSide, boolean>>({ top: true, bottom: true });
  const [copper, setCopper] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const routing = useRouting(WIDTH);
  const drag = useFootprintDrag(project, sheet.view.k);

  const pads = useMemo(() => pcbPads(drag.live, lookup), [drag.live, lookup]);
  const rats = useMemo(() => ratsnest(drag.live, lookup), [drag.live, lookup]);
  const unplaced = useMemo(() => project.parts.filter((p) => lookup(p.moduleId)?.pins?.length && !pcb.placements[p.id]), [project.parts, pcb.placements, lookup]);
  const problems = useMemo(() => issues.filter((i) => i.severity === 'error' && i.code.startsWith('pcb.')), [issues]);
  const placed = Object.keys(pcb.placements).length;
  const selectedPart = selection.length === 1 && pcb.placements[selection[0]] ? selection[0] : null;

  const fit = useCallback(() => sheet.fit(pcb.width, pcb.height, { top: 70, bottom: 60 }), [sheet, pcb.width, pcb.height]);
  useEffect(() => {
    if (remembered.fitted) return;
    remembered.fitted = true;
    fit();
  }, [fit]);

  const rotate = useCallback(() => {
    const at = selectedPart && pcb.placements[selectedPart];
    if (at) void dispatch({ type: 'pcb.place', partId: selectedPart, x: at.x, y: at.y, rotation: at.rotation + 90 });
  }, [selectedPart, pcb.placements]);

  const remove = useCallback(() => {
    if (copper) void dispatch({ type: 'pcb.trace.remove', ids: [copper] });
    else if (selectedPart) void dispatch({ type: 'pcb.unplace', partId: selectedPart });
    setCopper(null);
  }, [copper, selectedPart]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const key = e.key.toLowerCase();
      if (key === 'r') rotate();
      else if (key === 'x') setTool('route');
      // While copper is being drawn V drops a via; otherwise it is the arrange tool.
      else if (key === 'v') routing.draft ? routing.via() : setTool('select');
    };
    const onEscape = () => routing.cancel();
    window.addEventListener('keydown', onKey);
    window.addEventListener('rs:escape', onEscape);
    window.addEventListener('rs:pcb-delete', remove);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('rs:escape', onEscape);
      window.removeEventListener('rs:pcb-delete', remove);
    };
  }, [rotate, remove, routing]);

  const at = (e: { clientX: number; clientY: number }): Vec2 => {
    const [x, y] = sheet.toSheet(e.clientX, e.clientY);
    return [snap(x), snap(y)];
  };

  const onMove = (e: ReactPointerEvent) => {
    if (routing.draft) setCursor(at(e));
    if (!drag.move(e)) sheet.movePan(e);
  };

  const onUp = (e: ReactPointerEvent) => {
    if (drag.end()) return;
    if (sheet.endPan() !== 'click') return;
    // A click on the empty board: a corner of the copper being drawn, or "nothing selected".
    if (routing.draft) routing.corner(at(e));
    else {
      select([]);
      setCopper(null);
    }
  };

  const onFootprint = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 || tool !== 'select') return;
    e.stopPropagation();
    select([id]);
    setCopper(null);
    drag.begin(e, id);
  };

  const onPad = (pad: PcbPad) => (tool === 'route' ? routing.pad(pad) : select([pad.partId]));

  return (
    <div className="view">
      <svg ref={sheet.ref} className="sheet" onWheel={sheet.onWheel} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDoubleClick={() => routing.finish()}>
        <defs>
          <pattern id="pcb-grid" width={2.54} height={2.54} patternUnits="userSpaceOnUse">
            <circle cx={0} cy={0} r={0.09} fill="var(--line-strong)" />
          </pattern>
        </defs>
        <g transform={sheet.transform}>
          <BoardSheet
            project={drag.live}
            lookup={lookup}
            pads={pads}
            rats={rats}
            shown={shown}
            selection={selection}
            copper={copper}
            draft={routing.draft}
            cursor={cursor}
            draftWidth={WIDTH}
            marks={problems.filter((i) => i.board)}
            scale={sheet.view.k}
            onBackground={sheet.beginPan}
            onFootprint={onFootprint}
            onPad={onPad}
            onCopper={(id) => {
              setCopper(id);
              select([]);
            }}
          />
        </g>
      </svg>

      <div className="view-bars">
        <BoardToolbar
          tool={tool}
          setTool={(next) => {
            setTool(next);
            routing.cancel();
          }}
          layer={routing.layer}
          setLayer={routing.setLayer}
          shown={shown}
          toggleShown={(layer) => setShown((s) => ({ ...s, [layer]: !s[layer] }))}
          canRotate={!!selectedPart}
          canRemove={!!selectedPart || !!copper}
          onRotate={rotate}
          onRemove={remove}
          onFit={fit}
        />
        <BoardActions placed={placed} open={rats.length} problems={problems.length} routed={pcb.traces.length > 0} />
      </div>
      <PartsTray parts={unplaced} pcb={pcb} />

      {placed === 0 && unplaced.length === 0 ? (
        <div className="empty">
          <div className="box">
            <div className="ico">
              <CircuitBoard size={26} />
            </div>
            <h3>An empty board</h3>
            <p>This is the board that joins your electronic modules. Add them to the robot and connect them in Schematic; they then wait here to be placed, and “Route board” draws the copper.</p>
          </div>
        </div>
      ) : (
        <div className={`view-hint ${routing.draft ? 'live' : ''}`}>
          {routing.draft ? (
            <>
              Drawing <b>{routing.draft.net}</b> on the {routing.layer} layer — click for a corner · <b>V</b> drops a via and changes layer · click a pad of the same net to finish · Esc cancels
            </>
          ) : tool === 'route' ? (
            <>Click a wired pad to start a trace · dashed lines are connections still open</>
          ) : (
            <>Drag parts to arrange them · <b>R</b> turns one · “Route board” draws the copper · dashed lines are connections still open</>
          )}
        </div>
      )}
    </div>
  );
}
