import { CircuitBoard, LayoutGrid, MousePointer2, RotateCw, Route, Scan, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react';
import { footprintSize } from '@core/geometry';
import { pcbPads, ratsnest, type PcbPad } from '@core/pcb';
import type { PcbSide, Vec2 } from '@core/types';
import { NumberField } from '@/ui/NumberField';
import { netColor } from '@/ui/netColor';
import { dispatch, useApp, useLookup } from '@/state/store';

const saved = { x: 60, y: 60, k: 6, fitted: false };
const GRID = 0.5;
const snap = (v: number) => Math.round(v / GRID) * GRID;

interface Draft {
  netId: string;
  net: string;
  points: Vec2[];
}

export function Pcb() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const lookup = useLookup();
  const pcb = project.pcb;

  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: saved.x, y: saved.y, k: saved.k });
  const [tool, setTool] = useState<'select' | 'route'>('select');
  const [layer, setLayer] = useState<PcbSide>('top');
  const [width, setWidth] = useState(0.5);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [selectedTrace, setSelectedTrace] = useState<string | null>(null);
  const gesture = useRef<{ kind: 'pan' | 'drag'; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  useEffect(() => {
    Object.assign(saved, view);
  }, [view]);

  /** Live copy of the project with the footprint being dragged at its temporary position. */
  const live = useMemo(() => {
    if (!drag) return project;
    const pl = pcb.placements[drag.id];
    return pl ? { ...project, pcb: { ...pcb, placements: { ...pcb.placements, [drag.id]: { ...pl, x: drag.x, y: drag.y } } } } : project;
  }, [project, pcb, drag]);

  const pads = useMemo(() => pcbPads(live, lookup), [live, lookup]);
  const rats = useMemo(() => ratsnest(live, lookup), [live, lookup]);
  const unplaced = useMemo(() => project.parts.filter((p) => lookup(p.moduleId)?.pins?.length && !pcb.placements[p.id]), [project.parts, pcb.placements, lookup]);
  const placed = useMemo(
    () =>
      project.parts
        .filter((p) => live.pcb.placements[p.id])
        .map((part) => ({ part, pl: live.pcb.placements[part.id], size: footprintSize(lookup(part.moduleId)!) }))
        .filter((x) => x.size),
    [project.parts, live, lookup],
  );

  const fit = useCallback(() => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r?.width) return;
    const k = Math.max(1, Math.min((r.width - 300) / pcb.width, (r.height - 120) / pcb.height));
    setView({ k, x: (r.width + 220 - pcb.width * k) / 2, y: (r.height - pcb.height * k) / 2 });
  }, [pcb.width, pcb.height]);

  useEffect(() => {
    if (saved.fitted) return;
    saved.fitted = true;
    fit();
  }, [fit]);

  const selectedPlaced = selection.length === 1 && pcb.placements[selection[0]] ? selection[0] : null;

  const rotateSelected = useCallback(() => {
    if (!selectedPlaced) return;
    const pl = pcb.placements[selectedPlaced];
    void dispatch({ type: 'pcb.place', partId: selectedPlaced, x: pl.x, y: pl.y, rotation: pl.rotation + 90 });
  }, [selectedPlaced, pcb.placements]);

  const removeSelected = useCallback(() => {
    if (selectedTrace) {
      void dispatch({ type: 'pcb.trace.remove', ids: [selectedTrace] });
      setSelectedTrace(null);
    } else if (selectedPlaced) void dispatch({ type: 'pcb.unplace', partId: selectedPlaced });
  }, [selectedTrace, selectedPlaced]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey) rotateSelected();
      if (e.key.toLowerCase() === 'x') setTool('route');
      if (e.key.toLowerCase() === 'v') setTool('select');
    };
    const onEscape = () => setDraft(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('rs:escape', onEscape);
    window.addEventListener('rs:pcb-delete', removeSelected);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('rs:escape', onEscape);
      window.removeEventListener('rs:pcb-delete', removeSelected);
    };
  }, [rotateSelected, removeSelected]);

  const toBoard = (clientX: number, clientY: number): Vec2 => {
    const r = svgRef.current!.getBoundingClientRect();
    return [(clientX - r.left - view.x) / view.k, (clientY - r.top - view.y) / view.k];
  };

  const onWheel = (e: WheelEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const k = Math.min(60, Math.max(0.8, view.k * Math.exp(-e.deltaY * 0.0015)));
    setView({ k, x: px - ((px - view.x) / view.k) * k, y: py - ((py - view.y) / view.k) * k });
  };

  const beginPan = (e: ReactPointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    gesture.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origX: view.x, origY: view.y, moved: false };
  };

  const beginDrag = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 || tool !== 'select') return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const pl = pcb.placements[id];
    gesture.current = { kind: 'drag', startX: e.clientX, startY: e.clientY, origX: pl.x, origY: pl.y, moved: false };
    select([id]);
    setSelectedTrace(null);
    setDrag({ id, x: pl.x, y: pl.y });
  };

  const onMove = (e: ReactPointerEvent) => {
    if (draft) {
      const [x, y] = toBoard(e.clientX, e.clientY);
      setCursor([snap(x), snap(y)]);
    }
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) g.moved = true;
    if (g.kind === 'pan') setView((v) => ({ ...v, x: g.origX + dx, y: g.origY + dy }));
    else if (drag) setDrag({ id: drag.id, x: snap(g.origX + dx / view.k), y: snap(g.origY + dy / view.k) });
  };

  const onUp = (e: ReactPointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === 'pan' && !g.moved) {
      if (draft) {
        const [x, y] = toBoard(e.clientX, e.clientY);
        setDraft({ ...draft, points: [...draft.points, [snap(x), snap(y)]] });
      } else {
        select([]);
        setSelectedTrace(null);
      }
    }
    if (g.kind === 'drag' && drag) {
      const d = drag;
      setDrag(null);
      if (g.moved && (d.x !== g.origX || d.y !== g.origY)) void dispatch({ type: 'pcb.place', partId: d.id, x: d.x, y: d.y });
    }
  };

  const finishDraft = (points: Vec2[]) => {
    if (draft && points.length >= 2) void dispatch({ type: 'pcb.trace.add', net: draft.netId, points, layer, width });
    setDraft(null);
    setCursor(null);
  };

  const clickPad = (pad: PcbPad) => {
    if (tool !== 'route') {
      select([pad.partId]);
      return;
    }
    if (!draft) {
      if (!pad.netId || !pad.net) {
        useApp.getState().toast('info', `${pad.partId}.${pad.pinId} is not wired — connect it in the Schematic first.`);
        return;
      }
      setDraft({ netId: pad.netId, net: pad.net, points: [[pad.x, pad.y]] });
      setCursor([pad.x, pad.y]);
    } else if (pad.netId === draft.netId) {
      finishDraft([...draft.points, [pad.x, pad.y]]);
    } else {
      useApp.getState().toast('error', `That pad is on ${pad.net ?? 'no net'}; this trace belongs to ${draft.net}.`);
    }
  };

  const netName = (id: string) => project.nets.find((n) => n.id === id)?.name ?? '';
  const stroke = 1 / view.k;

  return (
    <div className="view">
      <svg ref={svgRef} className="sheet" onWheel={onWheel} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDoubleClick={() => draft && finishDraft(draft.points)}>
        <defs>
          <pattern id="pcb-grid" width={2.54} height={2.54} patternUnits="userSpaceOnUse">
            <circle cx={0} cy={0} r={0.09} fill="#2a3244" />
          </pattern>
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          <rect x={-3000} y={-3000} width={6000} height={6000} fill="url(#pcb-grid)" onPointerDown={beginPan} />
          <rect className="board-outline" x={0} y={0} width={pcb.width} height={pcb.height} rx={1.5} onPointerDown={beginPan} />
          <text x={0} y={-1.6} fill="#8b93a5" fontSize={2.2} fontFamily="var(--mono)">
            {pcb.width} × {pcb.height} mm
          </text>

          {(['bottom', 'top'] as const).map((side) =>
            pcb.traces
              .filter((t) => t.layer === side)
              .map((t) => (
                <polyline
                  key={t.id}
                  className={`trace ${t.layer} ${selectedTrace === t.id ? 'selected' : ''}`}
                  points={t.points.map((p) => p.join(',')).join(' ')}
                  strokeWidth={t.width}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    setSelectedTrace(t.id);
                    select([]);
                  }}
                >
                  <title>{`${t.id} · ${netName(t.netId)} · ${t.layer} · ${t.width} mm`}</title>
                </polyline>
              )),
          )}

          {placed.map(({ part, pl, size }) => {
            const turned = pl.rotation % 180 !== 0;
            const h = turned ? size.width : size.height;
            const w = turned ? size.height : size.width;
            // Small footprints carry their designator above the outline so it does not cover the pads.
            const refY = Math.min(w, h) < 12 ? pl.y - h / 2 - 1.5 : pl.y;
            return (
              <g key={part.id} className={`fp ${selection.includes(part.id) ? 'selected' : ''} ${pl.side}`}>
                <g transform={`translate(${pl.x},${pl.y}) rotate(${-pl.rotation})`}>
                  <rect className="fp-body" x={-size.width / 2} y={-size.height / 2} width={size.width} height={size.height} rx={0.6} onPointerDown={(e) => beginDrag(e, part.id)} />
                </g>
                <text className="fp-ref" x={pl.x} y={refY}>
                  {part.id}
                </text>
              </g>
            );
          })}

          {pads.map((pad) => (
            <g key={`${pad.partId}.${pad.pinId}`}>
              <circle
                className="pad"
                cx={pad.x}
                cy={pad.y}
                r={0.85}
                fill={pad.net ? netColor(pad.net) : '#c9a227'}
                opacity={draft && pad.netId !== draft.netId ? 0.3 : 1}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  clickPad(pad);
                }}
              >
                <title>{`${pad.partId}.${pad.pinId}${pad.net ? ` · ${pad.net}` : ' · not wired'}`}</title>
              </circle>
              <circle className="pad-hole" cx={pad.x} cy={pad.y} r={0.38} />
            </g>
          ))}

          {rats.map((l, i) => (
            <line key={i} className="rats" x1={l.from[0]} y1={l.from[1]} x2={l.to[0]} y2={l.to[1]} stroke={netColor(l.net)} strokeWidth={Math.max(0.1, stroke * 1.1)} />
          ))}

          {draft && <polyline className="trace-draft" points={[...draft.points, ...(cursor ? [cursor] : [])].map((p) => p.join(',')).join(' ')} strokeWidth={width} />}
        </g>
      </svg>

      <div className="view-toolbar">
        <button className={`icon-btn ${tool === 'select' ? 'on' : ''}`} title="Select / move (V)" onClick={() => { setTool('select'); setDraft(null); }}>
          <MousePointer2 size={16} />
        </button>
        <button className={`icon-btn ${tool === 'route' ? 'on' : ''}`} title="Route trace (X)" onClick={() => setTool('route')}>
          <Route size={16} />
        </button>
        <div className="sep" />
        <button className="btn sm ghost" title="Active copper layer for new traces" onClick={() => setLayer(layer === 'top' ? 'bottom' : 'top')}>
          <span className="dot" style={{ color: layer === 'top' ? 'var(--copper-top)' : 'var(--copper-bottom)' }} />
          {layer === 'top' ? 'Top' : 'Bottom'}
        </button>
        <span className="label">Width</span>
        <NumberField value={width} step={0.1} min={0.1} max={10} onCommit={setWidth} />
        <div className="sep" />
        <button className="icon-btn" title="Rotate selected footprint 90° (R)" disabled={!selectedPlaced} onClick={rotateSelected}>
          <RotateCw size={16} />
        </button>
        <button className="icon-btn" title="Remove selected trace / take footprint off the board (Del)" disabled={!selectedPlaced && !selectedTrace} onClick={removeSelected}>
          <Trash2 size={16} />
        </button>
        <button className="icon-btn" title="Fit board" onClick={fit}>
          <Scan size={16} />
        </button>
      </div>

      <div className="view-toolbar right">
        <span className="label">Board</span>
        <NumberField value={pcb.width} min={5} max={1000} onCommit={(v) => void dispatch({ type: 'pcb.board', width: v })} />
        <span className="muted">×</span>
        <NumberField value={pcb.height} min={5} max={1000} onCommit={(v) => void dispatch({ type: 'pcb.board', height: v })} />
        <span className="label">mm</span>
        <div className="sep" />
        <span className="label" style={{ color: rats.length ? 'var(--warn)' : 'var(--ok)' }}>
          {rats.length ? `${rats.length} unrouted` : 'Fully routed'}
        </span>
      </div>

      <div className="tray">
        <div className="panel-head">
          Not on the board
          <span className="count">{unplaced.length}</span>
          <button className="icon-btn sm" title="Place all in rows" disabled={!unplaced.length} onClick={() => void dispatch({ type: 'pcb.autoplace' })}>
            <LayoutGrid size={13} />
          </button>
        </div>
        <div className="tray-list">
          {unplaced.map((p) => (
            <div key={p.id} className="tree-item" title="Click to place at the board centre" onClick={() => void dispatch({ type: 'pcb.place', partId: p.id, x: pcb.width / 2, y: pcb.height / 2 })}>
              <span className="ref">{p.id}</span>
              <span className="name">{p.name}</span>
            </div>
          ))}
          {!unplaced.length && <div className="small muted" style={{ padding: '2px 12px 8px' }}>{placed.length ? 'Every electrical part is placed.' : 'No electrical parts in the project yet.'}</div>}
        </div>
      </div>

      {placed.length === 0 && unplaced.length === 0 ? (
        <div className="empty">
          <div className="box">
            <div className="ico">
              <CircuitBoard size={26} />
            </div>
            <h3>An empty board</h3>
            <p>This is the carrier board that ties your modules together. Add electrical parts and wire them in the Schematic; their footprints then wait in the tray on the left.</p>
          </div>
        </div>
      ) : (
        <div className={`view-hint ${draft ? 'live' : ''}`}>
          {draft ? (
            <>
              Routing <b>{draft.net}</b> on {layer} — click to add corners, click a pad of the same net to finish · double-click to stop here · Esc to cancel
            </>
          ) : tool === 'route' ? (
            <>Click a wired pad to start a trace · dashed lines are connections still to route</>
          ) : (
            <>Drag footprints to arrange them · <b>R</b> rotates · <b>X</b> routes · dashed lines are connections still to route</>
          )}
        </div>
      )}
    </div>
  );
}
