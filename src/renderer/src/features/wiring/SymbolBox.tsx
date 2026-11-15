import type { PointerEvent as ReactPointerEvent } from 'react';
import type { SymbolSide } from '@core/symbols';
import type { PinRef } from '@core/types';
import type { Sym } from '@/features/wiring/wiringModel';
import { SymbolDrawing, SymbolGraphic } from '@/features/wiring/SymbolGraphic';

interface SymbolBoxProps {
  sym: Sym;
  selected: boolean;
  /** Just changed by an agent. */
  flash: boolean;
  /** Pins that are on a net, as "PART.PIN". */
  wired: Set<string>;
  /** The pin a new wire is being drawn from. */
  from: PinRef | null;
  /** Pins of the net that is pointed at or selected: they light up, the others fade. */
  lit: Set<string> | null;
  /** How many pins of the module are not drawn because nothing is connected to them. */
  hidden: number;
  onGrab(e: ReactPointerEvent): void;
  onPin(ref: PinRef): void;
}

function labelLines(text: string, columns: number): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    if (!lines.length || `${lines[lines.length - 1]} ${word}`.length > columns) lines.push(word);
    else lines[lines.length - 1] += ` ${word}`;
  }
  return lines;
}

function pinText(side: SymbolSide, x: number, y: number, width: number, height: number) {
  if (side === 'left') return { nameX: 8, nameY: y + 5, idX: -7, idY: y - 6, anchor: 'start' as const, idAnchor: 'end' as const, edgeX: 0, edgeY: y };
  if (side === 'right') return { nameX: width - 8, nameY: y + 5, idX: width + 7, idY: y - 6, anchor: 'end' as const, idAnchor: 'start' as const, edgeX: width, edgeY: y };
  if (side === 'top') return { nameX: x, nameY: 20, idX: x + 7, idY: -7, anchor: 'middle' as const, idAnchor: 'start' as const, edgeX: x, edgeY: 0 };
  return { nameX: x, nameY: height - 8, idX: x + 7, idY: height + 18, anchor: 'middle' as const, idAnchor: 'start' as const, edgeX: x, edgeY: height };
}

/** Conventional engineering symbols; pin IDs and anchors come directly from the shared library. */
export function SymbolBox({ sym, selected, flash, wired, from, lit, hidden, onGrab, onPin }: SymbolBoxProps) {
  const { part, layout, def } = sym;
  const { width, height, body, bounds } = layout;
  const standard = def.schematicSymbol;
  const device = layout.device;
  // Leave the bottom terminal's power/ground label clear of the battery's value.
  const deviceTextY = height + (device === 'battery' && layout.pins.some((pin) => pin.side === 'bottom') ? 51 : 21);
  const connector = standard?.kind.startsWith('connector');
  const passive = standard && !connector;
  const columns = Math.max(18, Math.floor(width / 7.4));
  const names = labelLines(def.name, columns);
  const roles = part.name !== def.name ? labelLines(part.name, columns) : [];
  const valueParts = standard?.value.split(' · ').map((piece) => piece.trim()) ?? [];
  const subtype = def.subcategory?.replace(/\s+(capacitor|resistor)$/i, '') ?? '';
  const metadata = [subtype, ...valueParts.slice(1).filter((piece, i, pieces) => !subtype.toLowerCase().includes(piece.toLowerCase()) && pieces.findIndex((other) => other.toLowerCase() === piece.toLowerCase()) === i)].filter(Boolean).join(' · ');
  const captions = standard ? labelLines(metadata, 22).slice(0, 2) : [];
  return (
    <g className={`sym ${standard ? 'schematic-standard' : device ? `schematic-device schematic-${device}` : 'schematic-module'} ${selected ? 'selected' : ''} ${flash ? 'agent' : ''}`} transform={`translate(${sym.x},${sym.y})`} data-part-id={part.id}>
      <title>{`${part.id} · ${part.name} · ${def.name}${standard ? ` · ${standard.value}` : ''}${hidden ? ` · ${hidden} free pins hidden` : ''}`}</title>
      <rect className="schematic-symbol-hit sym-drag" x={bounds.x0} y={bounds.y0} width={bounds.x1 - bounds.x0} height={bounds.y1 - bounds.y0} onPointerDown={onGrab} />
      {device ? <>
        <SymbolDrawing primitives={layout.primitives} />
        <text className="sym-ref" x={0} y={-12} pointerEvents="none">{part.id}</text>
        <text className="sym-name" pointerEvents="none">{names.map((line, i) => <tspan key={i} x={0} y={deviceTextY + i * 18}>{line}</tspan>)}</text>
        <text className="schematic-device-caption" x={0} y={deviceTextY + names.length * 18} pointerEvents="none">{layout.deviceCaption}</text>
        <text className="schematic-symbol-role" pointerEvents="none">{roles.map((line, i) => <tspan key={i} x={0} y={deviceTextY + 18 + names.length * 18 + i * 17}>{line}</tspan>)}</text>
      </> : standard ? <>
        <SymbolGraphic kind={standard.kind} width={width} height={height} />
        <text className="schematic-standard-ref" x={passive ? 66 : 0} y={passive ? 9 : -12} pointerEvents="none">{part.id}</text>
        <text className="schematic-standard-value" x={passive ? 66 : 0} y={passive ? 29 : height + 20} pointerEvents="none">{valueParts[0]}</text>
        <text className="schematic-symbol-subtype" pointerEvents="none">{captions.map((line, i) => <tspan key={i} x={passive ? 66 : 0} y={(passive ? 45 : height + 36) + i * 13}>{line}</tspan>)}</text>
      </> : <>
        <rect className="sym-body" width={width} height={height} pointerEvents="none" />
        {sym.picture && layout.picture && <>
          <image className="schematic-symbol-picture" href={sym.picture} x={layout.picture.x0} y={layout.picture.y0} width={layout.picture.x1 - layout.picture.x0} height={layout.picture.y1 - layout.picture.y0} preserveAspectRatio="xMidYMid meet" pointerEvents="none" />
          <line className="schematic-symbol-picture-rule" x1={0} x2={width} y1={layout.picture.y1 + 7} y2={layout.picture.y1 + 7} pointerEvents="none" />
        </>}
        <text className="sym-ref" x={0} y={-12} pointerEvents="none">{part.id}</text>
        <text className="sym-name" pointerEvents="none">{names.map((line, i) => <tspan key={i} x={0} y={height + 21 + i * 18}>{line}</tspan>)}</text>
        <text className="schematic-symbol-role" pointerEvents="none">{roles.map((line, i) => <tspan key={i} x={0} y={height + 21 + names.length * 18 + i * 17}>{line}</tspan>)}</text>
      </>}
      <rect className="schematic-symbol-selection" x={body.x0 - 5} y={body.y0 - 5} width={body.x1 - body.x0 + 10} height={body.y1 - body.y0 + 10} />
      {layout.pins.map(({ pin, x, y, side }) => {
        const key = `${part.id}.${pin.id}`;
        const active = from?.partId === part.id && from.pinId === pin.id;
        const at = pinText(side, x, y, width, height);
        return (
          <g key={pin.id} opacity={lit && !lit.has(key) ? 0.35 : 1}>
            {!standard && !device && <>
              <line className="pin-line" x1={at.edgeX} y1={at.edgeY} x2={x} y2={y} />
              <text className="pin-label" x={at.nameX} y={at.nameY} textAnchor={at.anchor} pointerEvents="none">{pin.name}</text>
              <text className="schematic-pin-id" x={at.idX} y={at.idY} textAnchor={at.idAnchor} pointerEvents="none">{pin.id}</text>
            </>}
            {device && <>
              <text className="schematic-pin-id" x={side === 'left' ? x + 25 : side === 'right' ? x - 25 : x + 8} y={side === 'bottom' ? y - 9 : side === 'top' ? y + 17 : y + 5} textAnchor={side === 'right' ? 'end' : 'start'} pointerEvents="none">{side === 'left' || side === 'right' ? pin.name : pin.id}</text>
              {pin.name !== pin.id && <text className="schematic-pin-id" x={side === 'left' ? x + 5 : side === 'right' ? x - 5 : 80} y={side === 'top' ? 20 : side === 'bottom' ? height - 10 : y - 6} textAnchor={side === 'right' ? 'end' : 'start'} pointerEvents="none">{side === 'left' || side === 'right' ? pin.id : pin.name}</text>}
            </>}
            {connector && <text className="schematic-pin-id" x={17} y={y - 6} textAnchor="middle" pointerEvents="none">{pin.id}</text>}
            <circle
              className="pin-hit"
              cx={x}
              cy={y}
              r={8}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onPin({ partId: part.id, pinId: pin.id });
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
}
