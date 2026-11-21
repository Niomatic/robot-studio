import { Check, Focus, Minus, Plus, ScanLine, Undo2 } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { round } from '@core/math';
import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import { useSheetView } from '@/ui/useSheetView';
import { addSketchPoint, closePointChain, isPointChain, sketchFromPoints, sketchProblem } from '../sketchDraft';
import { dimensionedPoint, fitSketch, gridSpacing, handlesOf, reshape, SCREEN_ZOOM, splinePath, type SketchReference } from './sketchGeometry';
import { SketchGrid, SketchProfile } from './SketchSheet';
import { DimensionSnapControl, useDimensionSnap } from '../preview/DimensionSnapControl';
import { dimensionStep, snapDimension } from '../preview/dimensionSnap';
import './sketch.css';

type Tool = Sketch['type'] | null;
interface CanvasProps {
  value: Sketch | null;
  plane: PlaneName;
  tool: Tool;
  points: Vec2[];
  onPointsChange(points: Vec2[]): void;
  onUndoPoint(): void;
  reference?: SketchReference;
  onChange(value: Sketch): void;
  onToolChange(tool: Tool): void;
  selectedVertex: number;
  onSelectVertex(index: number): void;
  disabled?: boolean;
}

const PLANE_VIEWS = { XY: 'Top', XZ: 'Front', YZ: 'Right' };
function hint(tool: Tool, count: number, hasProfile: boolean, disabled: boolean) {
  if (tool === 'rect') return count ? 'Click the opposite corner' : 'Click the first corner of the rectangle';
  if (tool === 'circle') return count ? 'Click the edge to set the radius' : 'Click the centre of the circle';
  if (tool === 'polygon') return !count ? 'Click the first vertex' : count < 3 ? 'Click the next vertex' : 'Click the first vertex or press Enter to close';
  if (tool === 'spline') return !count ? 'Click the first spline fit point' : count < 3 ? 'Click the next fit point on the curve' : 'Double-click or press Enter to close the spline';
  if (!hasProfile) return 'Choose a drawing tool';
  return disabled ? 'Closed profile' : 'Closed profile · Drag a point or edit its dimensions';
}

export function SketchCanvas({ value, plane, tool, points, onPointsChange, onUndoPoint, reference, onChange, onToolChange, selectedVertex, onSelectVertex, disabled = false }: CanvasProps) {
  const [start] = useState({ x: 0, y: 0, k: 5 });
  const sheet = useSheetView(start, SCREEN_ZOOM);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const snap = useDimensionSnap();
  const [notice, setNotice] = useState('');
  const [drag, setDrag] = useState<{ handle: number; profile: Sketch; start: Vec2 } | null>(null);
  const press = useRef<{ point: Vec2; client: Vec2; startedShape: boolean } | null>(null);
  const interacted = useRef(false);
  const active = disabled ? null : tool;
  const step = gridSpacing(sheet.view.k);
  const increment = dimensionStep(snap, 1 / sheet.view.k);
  const invalid = useMemo(() => sketchProblem(value), [value]);

  function fit() {
    const rect = sheet.ref.current?.getBoundingClientRect();
    if (rect?.width && rect.height) sheet.setView(fitSketch(value, rect.width, rect.height, reference, points));
  }
  const fitUntouched = useEffectEvent(() => { if (!interacted.current) fit(); });
  useLayoutEffect(() => {
    fitUntouched();
    const observer = new ResizeObserver(fitUntouched);
    const el = sheet.ref.current;
    if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [sheet.ref]);
  useEffect(() => { fitUntouched(); }, [reference]);
  useLayoutEffect(() => { interacted.current = false; fitUntouched(); }, [plane]);
  useLayoutEffect(() => {
    press.current = null;
    setNotice(''); setCursor(null); setDrag(null);
    if (active) sheet.ref.current?.focus({ preventScroll: true });
  }, [active, plane, sheet.ref]);
  useEffect(() => { setNotice(''); }, [points]);
  const revealPoint = useEffectEvent(() => {
    const rect = sheet.ref.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    const last = points.at(-1);
    const outside = ([u, v]: Vec2) => {
      const px = sheet.view.x + u * sheet.view.k, py = sheet.view.y - v * sheet.view.k;
      return px < 0 || py < 0 || px > rect.width || py > rect.height;
    };
    if (last ? outside(last) : value && !active && handlesOf(value).every(outside)) fit();
  });
  useLayoutEffect(() => { revealPoint(); }, [points, value]);

  function zoom(factor: number) {
    const rect = sheet.ref.current!.getBoundingClientRect();
    const { x, y, k } = sheet.view;
    const scaled = Math.max(SCREEN_ZOOM.min, Math.min(SCREEN_ZOOM.max, k * factor));
    interacted.current = true;
    sheet.setView({ k: scaled, x: rect.width / 2 - (rect.width / 2 - x) * scaled / k, y: rect.height / 2 - (rect.height / 2 - y) * scaled / k });
  }
  function position(e: PointerEvent<SVGSVGElement>): Vec2 {
    const [u, v] = sheet.toSheet(e.clientX, e.clientY);
    if (points.length && (active === 'circle' || active === 'rect')) return dimensionedPoint(active, points[0], [u, -v], increment);
    if (drag && value && (value.type === 'rect' && drag.handle !== 4 || value.type === 'circle' && drag.handle === 1)) return [round(u, 6), round(-v, 6)];
    return [snapDimension(u, increment), snapDimension(-v, increment)];
  }
  function advance(next: ReturnType<typeof addSketchPoint>) {
    if ('error' in next) setNotice(next.error);
    else {
      setNotice('');
      if ('profile' in next) onChange(next.profile);
      else onPointsChange(next.points);
    }
  }
  const closeChain = () => { if (isPointChain(active)) advance(closePointChain(active, points)); };
  function place(p: Vec2) {
    if (active) advance(addSketchPoint(active, points, p, 9 / sheet.view.k));
  }
  const chain = isPointChain(active);
  const draft = drag ? drag.profile : active && !chain && points.length && cursor ? sketchFromPoints(active, [...points, cursor]) : null;
  const visible = draft || (!active ? value : null);
  const { x, y, k } = sheet.view;
  const px = ([u, v]: Vec2): Vec2 => [x + u * k, y - v * k];
  const last = points.at(-1);
  const next = cursor && (!last || cursor[0] !== last[0] || cursor[1] !== last[1]) ? cursor : null;
  const closingSpline = active === 'spline' && points.length >= 3 && (!next || Math.hypot(next[0] - points[0][0], next[1] - points[0][1]) <= 9 / k);
  const pointList = next && !closingSpline ? [...points, next] : points;
  const note = notice || (!active && invalid) || hint(active, points.length, !!value, disabled);
  return <div className="part-sketch-canvas">
    <svg ref={sheet.ref} tabIndex={0} aria-label="Sketch drawing canvas" className={active ? 'drawing' : undefined}
      onWheel={(e) => { interacted.current = true; sheet.onWheel(e); }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        interacted.current = true;
        const handle = e.target instanceof Element ? e.target.closest('[data-handle]') : null;
        if (active && e.button === 0) {
          press.current = { point: position(e), client: [e.clientX, e.clientY], startedShape: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        } else if (!disabled && value && handle && e.button === 0) {
          const index = Number(handle.getAttribute('data-handle'));
          if (isPointChain(value.type)) onSelectVertex(index);
          setDrag({ handle: index, profile: value, start: [e.clientX, e.clientY] });
          e.currentTarget.setPointerCapture(e.pointerId);
        } else sheet.beginPan(e);
        e.currentTarget.focus();
      }}
      onPointerMove={(e) => {
        if (sheet.movePan(e)) return;
        const p = position(e);
        setCursor(p);
        const start = press.current;
        if (start && !start.startedShape && !points.length && (active === 'rect' || active === 'circle') && Math.hypot(e.clientX - start.client[0], e.clientY - start.client[1]) >= 5) {
          start.startedShape = true;
          onPointsChange([start.point]);
        }
        if (drag && value && (drag.profile !== value || Math.hypot(e.clientX - drag.start[0], e.clientY - drag.start[1]) > 3)) {
          const edited = reshape(value, drag.handle, p, increment);
          if (edited) setDrag({ ...drag, profile: edited });
        }
      }}
      onPointerUp={(e) => {
        const pan = sheet.endPan();
        if (e.button !== 0 || pan === 'pan') return;
        if (press.current) { press.current = null; place(position(e)); }
        else if (drag) { if (drag.profile !== value) onChange(drag.profile); setDrag(null); }
        else if (pan === 'click') place(position(e));
      }}
      onPointerCancel={() => {
        sheet.endPan(); setDrag(null);
        if (press.current?.startedShape) onUndoPoint();
        press.current = null;
      }}
      onPointerLeave={() => setCursor(null)}
      onDoubleClick={(e) => { if (active === 'spline' && points.length >= 3) { e.preventDefault(); closeChain(); } }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && (active || drag)) {
          e.preventDefault(); e.stopPropagation(); setDrag(null); setNotice(''); onToolChange(null);
        } else if (e.key === 'Enter' && chain) {
          e.preventDefault(); e.stopPropagation(); closeChain();
        } else if ((e.key === 'Backspace' || e.key === 'Delete') && active && points.length) {
          e.preventDefault(); e.stopPropagation(); onUndoPoint(); setNotice('');
        } else if (e.key === 'Delete' && !active && !disabled && (value?.type === 'spline' || value?.type === 'polygon') && value.points.length > 3) {
          e.preventDefault(); e.stopPropagation();
          const index = Math.min(selectedVertex, value.points.length - 1);
          onChange({ ...value, points: value.points.filter((_, i) => i !== index) });
          onSelectVertex(Math.min(index, value.points.length - 2));
        }
      }}>
      <SketchGrid view={sheet.view} plane={plane} step={step} reference={reference} />
      {active && value && <g className="sk-previous"><SketchProfile profile={value} view={sheet.view} editing={false} interactive={false} /></g>}
      {visible && <SketchProfile profile={visible} view={sheet.view} editing={!!active} interactive={!active && !disabled} selectedVertex={selectedVertex} />}
      {active === 'polygon' && points.length > 0 && <polyline className="sk-chain" points={pointList.map((p) => px(p).join(',')).join(' ')} />}
      {active === 'spline' && points.length > 0 && <path className={closingSpline ? 'sk-profile provisional' : 'sk-chain'} d={splinePath(pointList.map(px), closingSpline)} />}
      {active && points.map((p, i) => <circle key={i} className={'sk-node' + (i === 0 && chain ? ' first' : '')} cx={px(p)[0]} cy={px(p)[1]} r={i === 0 && chain ? 5 : 3.4} />)}
      {active && cursor && <path className="sk-crosshair" transform={'translate(' + px(cursor).join(' ') + ')'} d="M -12 0 h 7 M 5 0 h 7 M 0 -12 v 7 M 0 5 v 7" />}
    </svg>
    <div className="sk-plane"><ScanLine size={18} /><div><strong>{plane} plane</strong><span>{PLANE_VIEWS[plane]} view</span></div></div>
    <div className="sk-view-controls">
      <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => zoom(1 / 1.4)}><Minus size={15} /></button>
      <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => zoom(1.4)}><Plus size={15} /></button>
      <button type="button" title="Fit sketch" aria-label="Fit sketch" onClick={fit}><Focus size={15} /></button>
    </div>
    <div className="sk-instruction" role="status" data-error={!!notice || !active && !!invalid}><span>{note}</span>
      {chain && points.length > 0 && <button type="button" title="Undo point (Backspace)" aria-label={active === 'spline' ? 'Undo fit point' : 'Undo vertex'} onClick={() => { onUndoPoint(); setNotice(''); sheet.ref.current?.focus(); }}><Undo2 size={13} /></button>}
      {chain && points.length >= 3 && <button type="button" onClick={closeChain}><Check size={13} /> Close profile</button>}
    </div>
    <div className="sk-readout"><DimensionSnapControl step={increment} /><span>Grid {round(step, 5)} mm</span>
      {cursor && <output>{plane[0]} {cursor[0]} · {plane[1]} {cursor[1]} mm</output>}
    </div>
  </div>;
}
