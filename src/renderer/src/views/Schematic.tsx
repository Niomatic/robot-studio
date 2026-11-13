import { Scan, Workflow } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react';
import { SCH, symbolLayout, type SymbolLayout } from '@core/schematic';
import type { ModuleDef, Net, PartInstance, PinRef } from '@core/types';
import { AUTO_NET, netColor } from '../components/common';
import { dispatch, useApp, useLookup } from '../store';

interface Sym {
  part: PartInstance;
  def: ModuleDef;
  layout: SymbolLayout;
  x: number;
  y: number;
}

interface End {
  x: number;
  y: number;
  side: 'left' | 'right';
  ref: PinRef;
}

/** Pan/zoom survives workspace switches. */
const saved = { x: 40, y: 30, k: 1, fitted: false };

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

type Pt = [number, number];
interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Orthogonal wire between two pin ends, leaving each pin in the direction it points. */
function route(a: End, b: End, lane: number): Pt[] {
  const out = (e: End) => e.x + (e.side === 'left' ? -12 : 12);
  const ax = out(a);
  const bx = out(b);
  let mid: number;
  if (a.side === b.side) mid = a.side === 'right' ? Math.max(ax, bx) + 14 + lane : Math.min(ax, bx) - 14 - lane;
  else mid = (ax + bx) / 2 + lane;
  return [[a.x, a.y], [ax, a.y], [mid, a.y], [mid, b.y], [bx, b.y], [b.x, b.y]];
}

/** True when any segment of the polyline passes through one of the rectangles. */
function crosses(pts: Pt[], rects: Rect[]): boolean {
  for (let i = 1; i < pts.length; i++) {
    const x0 = Math.min(pts[i - 1][0], pts[i][0]);
    const x1 = Math.max(pts[i - 1][0], pts[i][0]);
    const y0 = Math.min(pts[i - 1][1], pts[i][1]);
    const y1 = Math.max(pts[i - 1][1], pts[i][1]);
    if (rects.some((r) => x0 < r.x1 && x1 > r.x0 && y0 < r.y1 && y1 > r.y0)) return true;
  }
  return false;
}

const toPath = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');

export function Schematic() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedNet = useApp((s) => s.selectedNet);
  const select = useApp((s) => s.select);
  const selectNet = useApp((s) => s.selectNet);
  const agentTouched = useApp((s) => s.agentTouched);
  const lookup = useLookup();

  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: saved.x, y: saved.y, k: saved.k });
  const [panning, setPanning] = useState(false);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [wiring, setWiring] = useState<PinRef | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [flash, setFlash] = useState<string[]>([]);
  const gesture = useRef<{ kind: 'pan' | 'drag'; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  useEffect(() => {
    Object.assign(saved, view);
  }, [view]);

  useEffect(() => {
    if (!agentTouched.ids.length) return;
    setFlash(agentTouched.ids);
    const t = window.setTimeout(() => setFlash([]), 1600);
    return () => window.clearTimeout(t);
  }, [agentTouched]);

  useEffect(() => {
    const cancel = () => setWiring(null);
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, []);

  const symbols = useMemo(() => {
    const list: Sym[] = [];
    for (const part of project.parts) {
      const def = lookup(part.moduleId);
      if (!def?.pins?.length) continue;
      const at = drag?.id === part.id ? drag : (part.schematic ?? { x: 60, y: 40 });
      list.push({ part, def, layout: symbolLayout(def), x: at.x, y: at.y });
    }
    return list;
  }, [project.parts, lookup, drag]);

  const endOf = useCallback(
    (ref: PinRef): End | null => {
      const sym = symbols.find((s) => s.part.id === ref.partId);
      const pin = sym?.layout.byId[ref.pinId];
      return sym && pin ? { x: sym.x + pin.x, y: sym.y + pin.y, side: pin.side, ref } : null;
    },
    [symbols],
  );

  const wired = useMemo(() => new Set(project.nets.flatMap((n) => n.nodes.map((nd) => `${nd.partId}.${nd.pinId}`))), [project.nets]);

  /**
   * Small signal nets are drawn as wires. Supply/ground nets, large nets, and any net whose
   * wire would have to cut through a symbol are drawn as labels on each pin instead.
   */
  const netView = useMemo(() => {
    const bodies: Rect[] = symbols.map((s) => ({ x0: s.x - 4, y0: s.y - 4, x1: s.x + s.layout.width + 4, y1: s.y + s.layout.height + 4 }));
    return project.nets.map((net: Net, index) => {
      const ends = net.nodes.map(endOf).filter((e): e is End => e !== null);
      const supply = net.nodes.some((nd) => {
        const kind = lookup(project.parts.find((p) => p.id === nd.partId)?.moduleId ?? '')?.pins?.find((x) => x.id === nd.pinId)?.kind;
        return kind === 'ground' || kind === 'power_in' || kind === 'power_out';
      });
      const sorted = [...ends].sort((a, b) => a.x - b.x || a.y - b.y);
      const routes: Pt[][] = [];
      for (let i = 1; i < sorted.length; i++) routes.push(route(sorted[i - 1], sorted[i], (index % 5) * 6));
      const flags = supply || ends.length > 3 || routes.some((r) => crosses(r, bodies));
      // A two-pin net without a name of its own is labelled with where it goes.
      const label = (e: End): string => {
        if (!AUTO_NET.test(net.name) || ends.length !== 2) return net.name;
        const other = ends.find((o) => o !== e)!;
        return `${other.ref.partId}.${other.ref.pinId}`;
      };
      return { net, ends, flags, label, paths: flags ? [] : routes.map(toPath), color: netColor(net.name) };
    });
  }, [project.nets, project.parts, symbols, endOf, lookup]);

  const toSheet = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left - view.x) / view.k, y: (clientY - r.top - view.y) / view.k };
  };

  const fit = useCallback(() => {
    const svg = svgRef.current;
    if (!svg || !symbols.length) return;
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of symbols) {
      x0 = Math.min(x0, s.x - 110);
      y0 = Math.min(y0, s.y - 40);
      x1 = Math.max(x1, s.x + s.layout.width + 110);
      y1 = Math.max(y1, s.y + s.layout.height + 30);
    }
    const k = Math.min(1.4, Math.max(0.25, Math.min(r.width / (x1 - x0), r.height / (y1 - y0))));
    setView({ k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: (r.height - (y1 - y0) * k) / 2 - y0 * k });
  }, [symbols]);

  useEffect(() => {
    if (saved.fitted || !symbols.length) return;
    saved.fitted = true;
    fit();
  }, [fit, symbols.length]);

  const onWheel = (e: WheelEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const k = Math.min(3, Math.max(0.2, view.k * Math.exp(-e.deltaY * 0.0015)));
    setView({ k, x: px - ((px - view.x) / view.k) * k, y: py - ((py - view.y) / view.k) * k });
  };

  const beginPan = (e: ReactPointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    gesture.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origX: view.x, origY: view.y, moved: false };
    setPanning(true);
  };

  const beginDrag = (e: ReactPointerEvent, sym: Sym) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    gesture.current = { kind: 'drag', startX: e.clientX, startY: e.clientY, origX: sym.x, origY: sym.y, moved: false };
    select([sym.part.id], e.shiftKey || e.ctrlKey);
    setDrag({ id: sym.part.id, x: sym.x, y: sym.y });
  };

  const onMove = (e: ReactPointerEvent) => {
    if (wiring) setCursor(toSheet(e.clientX, e.clientY));
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) g.moved = true;
    if (g.kind === 'pan') setView((v) => ({ ...v, x: g.origX + dx, y: g.origY + dy }));
    else if (drag) setDrag({ id: drag.id, x: snap(g.origX + dx / view.k), y: snap(g.origY + dy / view.k) });
  };

  const onUp = () => {
    const g = gesture.current;
    gesture.current = null;
    setPanning(false);
    if (!g) return;
    if (g.kind === 'pan' && !g.moved) {
      select([]);
      selectNet(null);
      setWiring(null);
    }
    if (g.kind === 'drag' && drag) {
      const d = drag;
      setDrag(null);
      if (g.moved && (d.x !== g.origX || d.y !== g.origY)) void dispatch({ type: 'part.update', id: d.id, patch: { schematic: { x: d.x, y: d.y } } });
    }
  };

  const clickPin = (ref: PinRef) => {
    if (!wiring) {
      setWiring(ref);
      setCursor(null);
    } else if (wiring.partId === ref.partId && wiring.pinId === ref.pinId) {
      setWiring(null);
    } else {
      void dispatch({ type: 'net.connect', pins: [wiring, ref] });
      setWiring(null);
    }
  };

  const wiringEnd = wiring ? endOf(wiring) : null;

  return (
    <div className="view">
      <svg ref={svgRef} className={`sheet ${panning ? 'panning' : ''}`} onWheel={onWheel} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <defs>
          <pattern id="sch-grid" width={SCH.grid} height={SCH.grid} patternUnits="userSpaceOnUse">
            <circle cx={0} cy={0} r={0.9} fill="#262d3d" />
          </pattern>
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          <rect x={-20000} y={-20000} width={40000} height={40000} fill="url(#sch-grid)" onPointerDown={beginPan} />

          {/* wires and net labels */}
          {netView.map(({ net, ends, flags, label, paths, color }) => {
            const sel = selectedNet === net.id;
            return (
              <g key={net.id}>
                {paths.map((d, i) => (
                  <g key={i}>
                    <path className={`wire ${sel ? 'selected' : ''}`} d={d} stroke={color} />
                    <path className="wire-hit" d={d} onClick={() => selectNet(net.id)}>
                      <title>{net.name}</title>
                    </path>
                  </g>
                ))}
                {!flags &&
                  ends.length > 2 &&
                  [...ends]
                    .sort((a, b) => a.x - b.x || a.y - b.y)
                    .slice(1, -1)
                    .map((e, i) => <circle key={i} className="junction" cx={e.x} cy={e.y} r={3} fill={color} />)}
                {flags &&
                  ends.map((e) => {
                    const text = label(e);
                    const w = text.length * 6.6 + 12;
                    const left = e.side === 'left';
                    const x = left ? e.x - 6 - w : e.x + 6;
                    return (
                      <g key={`${e.ref.partId}.${e.ref.pinId}`} className="net-flag" onClick={() => selectNet(net.id)}>
                        <line x1={e.x} y1={e.y} x2={left ? e.x - 6 : e.x + 6} y2={e.y} stroke={color} strokeWidth={1.6} />
                        <rect x={x} y={e.y - 8} width={w} height={16} rx={3} fill={sel ? color : '#10141d'} stroke={color} />
                        <text x={x + w / 2} y={e.y + 3.6} textAnchor="middle" fill={sel ? '#0b0d11' : color}>
                          {text}
                        </text>
                        <title>{`Net ${net.name}`}</title>
                      </g>
                    );
                  })}
              </g>
            );
          })}

          {/* symbols */}
          {symbols.map((s) => {
            const selected = selection.includes(s.part.id);
            const { width, height } = s.layout;
            return (
              <g key={s.part.id} className={`sym ${selected ? 'selected' : ''} ${flash.includes(s.part.id) ? 'agent' : ''}`} transform={`translate(${s.x},${s.y})`}>
                <rect className="sym-body sym-drag" width={width} height={height} rx={7} onPointerDown={(e) => beginDrag(e, s)} />
                <path className="sym-head" d={`M1,${SCH.header - 4} V8 a7,7 0 0 1 7,-7 H${width - 8} a7,7 0 0 1 7,7 V${SCH.header - 4} Z`} pointerEvents="none" />
                <text className="sym-ref" x={10} y={17} pointerEvents="none">
                  {s.part.id}
                </text>
                <text className="sym-name" x={width - 9} y={17} textAnchor="end" pointerEvents="none">
                  {s.part.name.length > width / 7.5 - s.part.id.length - 2 ? `${s.part.name.slice(0, Math.max(3, Math.floor(width / 7.5) - s.part.id.length - 3))}…` : s.part.name}
                </text>
                {s.layout.pins.map(({ pin, x, y, side }) => {
                  const ref = { partId: s.part.id, pinId: pin.id };
                  const key = `${s.part.id}.${pin.id}`;
                  const active = wiring?.partId === s.part.id && wiring.pinId === pin.id;
                  const inner = side === 'left' ? 0 : width;
                  return (
                    <g key={pin.id}>
                      <line className="pin-line" x1={inner} y1={y} x2={x} y2={y} />
                      <text className="pin-label" x={side === 'left' ? 8 : width - 8} y={y + 3.8} textAnchor={side === 'left' ? 'start' : 'end'} fill={pin.kind === 'ground' ? 'var(--net-ground)' : pin.kind.startsWith('power') ? 'var(--net-power)' : undefined} pointerEvents="none">
                        {pin.name}
                      </text>
                      <circle
                        className="pin-hit"
                        cx={x}
                        cy={y}
                        r={8}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          clickPin(ref);
                        }}
                      >
                        <title>{`${key} · ${pin.kind.replace('_', ' ')}${pin.functions ? ` · ${pin.functions.join(', ')}` : ''}`}</title>
                      </circle>
                      <circle className={`pin-dot ${wired.has(key) ? 'wired' : ''} ${active ? 'active' : ''}`} cx={x} cy={y} r={3} />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {wiringEnd && cursor && <line className="rubber" x1={wiringEnd.x} y1={wiringEnd.y} x2={cursor.x} y2={cursor.y} />}
        </g>
      </svg>

      <div className="view-toolbar">
        <button className="icon-btn" title="Fit sheet" onClick={fit}>
          <Scan size={16} />
        </button>
        <span className="label">{Math.round(view.k * 100)}%</span>
      </div>

      {symbols.length === 0 ? (
        <div className="empty">
          <div className="box">
            <div className="ico">
              <Workflow size={26} />
            </div>
            <h3>Nothing to wire yet</h3>
            <p>Parts with electrical pins — controllers, drivers, motors, sensors, batteries — appear here as symbols the moment you add them to the project.</p>
          </div>
        </div>
      ) : (
        <div className={`view-hint ${wiring ? 'live' : ''}`}>
          {wiring ? (
            <>
              Wiring from <b>{wiring.partId}.{wiring.pinId}</b> — click another pin to connect · Esc to cancel
            </>
          ) : (
            <>Click a pin, then another pin, to wire them · drag a symbol to move it · click a wire or label to select its net</>
          )}
        </div>
      )}
    </div>
  );
}
