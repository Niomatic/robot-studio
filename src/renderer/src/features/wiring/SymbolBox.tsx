import type { PointerEvent as ReactPointerEvent } from 'react';
import { SCH } from '@core/schematic';
import type { PinRef } from '@core/types';
import type { Sym } from '@/features/wiring/wiringModel';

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

const pinColor = (kind: string): string | undefined => (kind === 'ground' ? 'var(--net-ground)' : kind.startsWith('power') ? 'var(--net-power)' : undefined);

/** One part on the wiring sheet: a box with its name and its pins left and right. */
export function SymbolBox({ sym, selected, flash, wired, from, lit, hidden, onGrab, onPin }: SymbolBoxProps) {
  const { part, layout } = sym;
  const { width, height } = layout;
  const room = Math.max(3, Math.floor(width / 7.5) - part.id.length - 3);
  return (
    <g className={`sym ${selected ? 'selected' : ''} ${flash ? 'agent' : ''}`} transform={`translate(${sym.x},${sym.y})`}>
      <rect className="sym-body sym-drag" width={width} height={height} rx={7} onPointerDown={onGrab} />
      <path className="sym-head" d={`M1,${SCH.header - 4} V8 a7,7 0 0 1 7,-7 H${width - 8} a7,7 0 0 1 7,7 V${SCH.header - 4} Z`} pointerEvents="none" />
      <text className="sym-ref" x={10} y={17} pointerEvents="none">
        {part.id}
      </text>
      <text className="sym-name" x={width - 9} y={17} textAnchor="end" pointerEvents="none">
        {part.name.length > room + 1 ? `${part.name.slice(0, room)}…` : part.name}
      </text>
      {hidden > 0 && (
        <text className="sym-more" x={width / 2} y={height - 4} textAnchor="middle" pointerEvents="none">
          + {hidden} free pin{hidden > 1 ? 's' : ''}
        </text>
      )}
      {layout.pins.map(({ pin, x, y, side }) => {
        const key = `${part.id}.${pin.id}`;
        const active = from?.partId === part.id && from.pinId === pin.id;
        return (
          <g key={pin.id} opacity={lit && !lit.has(key) ? 0.35 : 1}>
            <line className="pin-line" x1={side === 'left' ? 0 : width} y1={y} x2={x} y2={y} />
            <text className="pin-label" x={side === 'left' ? 8 : width - 8} y={y + 3.8} textAnchor={side === 'left' ? 'start' : 'end'} fill={pinColor(pin.kind)} pointerEvents="none">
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
