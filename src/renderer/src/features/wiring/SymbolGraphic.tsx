import { symbolGraphic, type SchematicSymbolKind, type SymbolPrimitive } from '@core/symbols';

interface SymbolGraphicProps { kind: SchematicSymbolKind; width: number; height: number }

export function SymbolDrawing({ primitives }: { primitives: readonly SymbolPrimitive[] }) {
  const fill = (value: 'none' | 'foreground' | 'background') => value === 'foreground' ? 'currentColor' : value === 'background' ? 'var(--sch-body,var(--bg-1))' : 'none';
  return <g stroke="currentColor" fill="none" pointerEvents="none" aria-hidden="true">{primitives.map((shape, i) => shape.type === 'line'
    ? <line key={i} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} strokeWidth={shape.strokeWidth} />
    : shape.type === 'circle'
      ? <circle key={i} cx={shape.cx} cy={shape.cy} r={shape.radius} strokeWidth={shape.strokeWidth} fill={fill(shape.fill)} />
      : <rect key={i} x={shape.x} y={shape.y} width={shape.width} height={shape.height} strokeWidth={shape.strokeWidth} fill={fill(shape.fill)} />)}</g>;
}

/** Standard symbol strokes only; SymbolBox owns labels, selection, wiring and dragging. */
export function SymbolGraphic({ kind, width, height }: SymbolGraphicProps) {
  const graphic = symbolGraphic(kind);
  return (
    <g className="standard-symbol-graphic" transform={`scale(${width / graphic.width},${height / graphic.height})`} stroke="currentColor" fill="none" pointerEvents="none" aria-hidden="true">
      <title>{`${graphic.source.libraryId} · ${graphic.source.author} · ${graphic.source.license}`}</title>
      <SymbolDrawing primitives={graphic.primitives} />
    </g>
  );
}
