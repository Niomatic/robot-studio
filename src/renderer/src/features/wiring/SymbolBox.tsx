import { BUNDLE, PICTURE_BAND, SCH, type SymbolLayout } from '@core/schematic';
import { CodeXml } from 'lucide-react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { standardPictureUrl } from '@core/library/standard';
import type { SymbolSide } from '@core/symbols';
import type { PartInstance, PinRef } from '@core/types';
import type { Sym } from '@/features/wiring/wiringModel';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';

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
  /** A press on the symbol — on one of its sub-components, with its number (brief 166, S3g). */
  onGrab(e: ReactPointerEvent, unit?: number): void;
  onPin(ref: PinRef): void;
  /** The pointer is on (true) or leaves (false) the part's picture: the sheet shows it large. */
  onPeek?(over: boolean): void;
  /** Opens the unit's code in the Code place; only a programmed unit has the link. */
  onCode?(): void;
}

/** The link from a programmed unit to its code (brief 124): a small chip just above the top right of its box. */
function CodeLink({ sym, open }: { sym: Sym; open(): void }) {
  const at = sym.layout.code!;
  const files = sym.code?.files ?? 0;
  return <g className="schematic-code-link" role="link" tabIndex={0} aria-label={`Open the code of ${sym.part.id}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); open(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } }}>
    <title>{`Open the code of ${sym.part.id} in Code · ${files ? `${files} source file${files === 1 ? '' : 's'}, opens ${sym.code!.path}` : `no code yet: opens its pin map, ${sym.code?.path}`}`}</title>
    <rect x={at.x0} y={at.y0} width={at.x1 - at.x0} height={at.y1 - at.y0} rx={5} />
    <CodeXml x={at.x0 + 6} y={at.y0 + 3} width={12} height={12} />
    <text x={at.x0 + 22} y={at.y0 + 13}>Code</text>
  </g>;
}

/** At most `count` lines of `columns` characters; what does not fit ends in an ellipsis. */
function fitLines(text: string, columns: number, count: number): string[] {
  const lines = labelLines(text, columns).flatMap((line) => line.length > columns ? [line.slice(0, columns)] : [line]);
  if (lines.length <= count) return lines;
  const kept = lines.slice(0, count);
  kept[count - 1] = `${kept[count - 1].slice(0, Math.max(1, columns - 1)).trimEnd()}…`;
  return kept;
}

function labelLines(text: string, columns: number): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    if (!lines.length || `${lines[lines.length - 1]} ${word}`.length > columns) lines.push(word);
    else lines[lines.length - 1] += ` ${word}`;
  }
  return lines;
}

/**
 * Where a pin's name and id go. On a box's top and bottom (brief 166, S3c) the name runs down the box, read upward as
 * KiCad writes it: from under the header for a top pin, up from the bottom edge for a bottom one.
 */
function pinText(side: SymbolSide, x: number, y: number, width: number, height: number, header = 20) {
  if (side === 'left') return { nameX: 8, nameY: y + 5, idX: -7, idY: y - 6, anchor: 'start' as const, idAnchor: 'end' as const, edgeX: 0, edgeY: y };
  if (side === 'right') return { nameX: width - 8, nameY: y + 5, idX: width + 7, idY: y - 6, anchor: 'end' as const, idAnchor: 'start' as const, edgeX: width, edgeY: y };
  if (side === 'top') return { nameX: x + 4, nameY: header + 4, idX: x + 5, idY: -7, anchor: 'end' as const, idAnchor: 'start' as const, edgeX: x, edgeY: 0, upright: true };
  return { nameX: x + 4, nameY: height - 6, idX: x + 5, idY: height + 16, anchor: 'start' as const, idAnchor: 'start' as const, edgeX: x, edgeY: height, upright: true };
}

/** Conventional engineering symbols; pin IDs and anchors come directly from the shared library. */
/**
 * The header of a unit with a picture (briefs 114, 121): its picture as a square avatar, its friendly title
 * and what it exactly is beside it, a hairline under them. Pointing at the avatar shows it large.
 */
function UnitHeader({ sym, onGrab, onPeek }: { sym: Sym; onGrab(e: ReactPointerEvent): void; onPeek?(over: boolean): void }) {
  const picture = sym.layout.picture!, title = sym.layout.title!;
  const columns = Math.max(8, Math.floor((title.x1 - title.x0) / 7.6));
  const titleLines = fitLines(sym.title ?? sym.part.name, columns, sym.detail ? 2 : 3);
  const detail = sym.detail ? fitLines(sym.detail, Math.floor((title.x1 - title.x0) / 6.1), 1)[0] : undefined;
  const top = title.y0 + (title.y1 - title.y0 - (titleLines.length * 16 + (detail ? 14 : 0))) / 2;
  return <>
    <rect className="schematic-avatar-frame" x={picture.x0} y={picture.y0} width={picture.x1 - picture.x0} height={picture.y1 - picture.y0} rx={6} pointerEvents="none" />
    <image className="schematic-symbol-picture" href={sym.picture} x={picture.x0 + 3} y={picture.y0 + 3} width={picture.x1 - picture.x0 - 6} height={picture.y1 - picture.y0 - 6} preserveAspectRatio="xMidYMid meet" pointerEvents="none" />
    <rect className="schematic-avatar-hit sym-drag" x={picture.x0} y={picture.y0} width={picture.x1 - picture.x0} height={picture.y1 - picture.y0} onPointerDown={onGrab} onPointerEnter={() => onPeek?.(true)} onPointerLeave={() => onPeek?.(false)} />
    <text className="schematic-unit-title" pointerEvents="none">{titleLines.map((line, i) => <tspan key={i} x={title.x0} y={top + 12 + i * 16}>{line}</tspan>)}</text>
    {detail && <text className="schematic-unit-detail" x={title.x0} y={top + titleLines.length * 16 + 11} pointerEvents="none">{detail}</text>}
    <line className="schematic-symbol-picture-rule" x1={0} x2={sym.layout.width} y1={picture.y1 + 7} y2={picture.y1 + 7} pointerEvents="none" />
  </>;
}

export function SymbolBox(props: SymbolBoxProps) {
  // A part drawn as its sub-components is a bundle of boxes (brief 166, S3g).
  if (props.sym.layout.units) return <SymbolBundle {...props} />;
  return <OneSymbol {...props} />;
}

function OneSymbol({ sym, selected, flash, wired, from, lit, hidden, onGrab, onPin, onPeek, onCode }: SymbolBoxProps) {
  const { part, layout, def } = sym;
  const { width, height, body, bounds } = layout;
  const standard = def.schematicSymbol;
  const device = layout.device;
  // Leave the bottom terminal's power/ground label clear of the battery's value.
  const deviceTextY = height + (device === 'battery' && layout.pins.some((pin) => pin.side === 'bottom') ? 51 : 21);
  const connector = standard?.kind.startsWith('connector');
  // A two-terminal symbol is written beside itself when upright, above and below when it lies (brief 138).
  const text = layout.text;
  const columns = Math.max(18, Math.floor(width / 7.4));
  const names = labelLines(def.name, columns);
  const roles = part.name !== def.name ? labelLines(part.name, columns) : [];
  const valueParts = standard?.value.split(' · ').map((piece) => piece.trim()) ?? [];
  const subtype = def.subcategory?.replace(/\s+(capacitor|resistor|inductor)$/i, '') ?? '';
  const metadata = [subtype, ...valueParts.slice(1).filter((piece, i, pieces) => !subtype.toLowerCase().includes(piece.toLowerCase()) && pieces.findIndex((other) => other.toLowerCase() === piece.toLowerCase()) === i)].filter(Boolean).join(' · ');
  const captions = standard ? labelLines(metadata, 22).slice(0, 2) : [];
  // A standard component shows what it physically is, small: a tantalum is told from an electrolytic at a glance (brief 134).
  const thumb = standard && standardPictureUrl(def.id);
  // A box with pins on top or at the bottom keeps its designator above them and its name under them (brief 166, S3c).
  const hasTop = layout.pins.some((pin) => pin.side === 'top'), under = height + 21 + (layout.pins.some((pin) => pin.side === 'bottom') ? SCH.stub + 8 : 0);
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
        <SymbolDrawing primitives={layout.primitives} />
        <text className="schematic-standard-ref" x={text?.x ?? 0} y={text?.ref ?? -12} textAnchor={text?.anchor} pointerEvents="none">{part.id}</text>
        <text className="schematic-standard-value" x={text?.x ?? 0} y={text?.value ?? height + 20} textAnchor={text?.anchor} pointerEvents="none">{valueParts[0]}</text>
        <text className="schematic-symbol-subtype" textAnchor={text?.anchor} pointerEvents="none">{captions.map((line, i) => <tspan key={i} x={text?.x ?? 0} y={(text?.caption ?? height + 36) + i * 13}>{line}</tspan>)}</text>
        {thumb && text && <>
          <rect className="schematic-part-thumb-frame" x={text.thumb.x0} y={text.thumb.y0} width={text.thumb.x1 - text.thumb.x0} height={text.thumb.y1 - text.thumb.y0} rx={3} pointerEvents="none" />
          <image className="schematic-part-thumb" href={thumb} x={text.thumb.x0} y={text.thumb.y0} width={text.thumb.x1 - text.thumb.x0} height={text.thumb.y1 - text.thumb.y0} pointerEvents="none" />
          <rect className="schematic-avatar-hit sym-drag" x={text.thumb.x0} y={text.thumb.y0} width={text.thumb.x1 - text.thumb.x0} height={text.thumb.y1 - text.thumb.y0} onPointerDown={onGrab} onPointerEnter={() => onPeek?.(true)} onPointerLeave={() => onPeek?.(false)} />
        </>}
      </> : <>
        <rect className="sym-body" width={width} height={height} pointerEvents="none" />
        <text className="sym-ref" x={0} y={-12 - (hasTop ? SCH.stub : 0)} pointerEvents="none">{part.id}</text>
        {layout.code && sym.code && onCode && <CodeLink sym={sym} open={onCode} />}
        {sym.picture && layout.picture && layout.title ? <UnitHeader sym={sym} onGrab={onGrab} onPeek={onPeek} /> : <>
          <text className="sym-name" pointerEvents="none">{names.map((line, i) => <tspan key={i} x={0} y={under + i * 18}>{line}</tspan>)}</text>
          <text className="schematic-symbol-role" pointerEvents="none">{roles.map((line, i) => <tspan key={i} x={0} y={under + names.length * 18 + i * 17}>{line}</tspan>)}</text>
        </>}
      </>}
      <rect className="schematic-symbol-selection" x={body.x0 - 5} y={body.y0 - 5} width={body.x1 - body.x0 + 10} height={body.y1 - body.y0 + 10} />
      <SymbolPins layout={layout} part={part} standard={!!standard} device={!!device} connector={!!connector} header={sym.picture && layout.title ? SCH.header + PICTURE_BAND : SCH.header} wired={wired} from={from} lit={lit} onPin={onPin} />
    </g>
  );
}

/** A symbol's pins: each one's lead, name and number, where a wire attaches, and its no-connect flag (an × where a wire would attach). */
function SymbolPins({ layout, part, standard, device, connector, header, wired, from, lit, onPin }: { layout: SymbolLayout; part: PartInstance; standard: boolean; device: boolean; connector: boolean; header: number; wired: Set<string>; from: PinRef | null; lit: Set<string> | null; onPin(ref: PinRef): void }) {
  const { width, height } = layout;
  const flagged = new Set(part.schematic?.noConnect ?? []);
  return <>
      {layout.pins.map(({ pin, x, y, side }) => {
        const key = `${part.id}.${pin.id}`;
        const active = from?.partId === part.id && from.pinId === pin.id;
        const at = pinText(side, x, y, width, height, header);
        return (
          <g key={pin.id} className="pin" data-pin-id={pin.id} opacity={lit && !lit.has(key) ? 0.35 : 1}>
            {!standard && !device && <>
              <line className="pin-line" x1={at.edgeX} y1={at.edgeY} x2={x} y2={y} />
              <text className="pin-label" x={at.nameX} y={at.nameY} textAnchor={at.anchor} transform={at.upright ? `rotate(-90 ${at.nameX} ${at.nameY})` : undefined} pointerEvents="none">{pin.name}</text>
              <text className="schematic-pin-id" x={at.idX} y={at.idY} textAnchor={at.idAnchor} pointerEvents="none">{pin.id}</text>
            </>}
            {device && <>
              <text className="schematic-pin-id" x={side === 'left' ? x + 25 : side === 'right' ? x - 25 : x + 8} y={side === 'bottom' ? y - 9 : side === 'top' ? y + 17 : y + 5} textAnchor={side === 'right' ? 'end' : 'start'} pointerEvents="none">{side === 'left' || side === 'right' ? pin.name : pin.id}</text>
              {pin.name !== pin.id && <text className="schematic-pin-id" x={side === 'left' ? x + 5 : side === 'right' ? x - 5 : 80} y={side === 'top' ? 20 : side === 'bottom' ? height - 10 : y - 6} textAnchor={side === 'right' ? 'end' : 'start'} pointerEvents="none">{side === 'left' || side === 'right' ? pin.id : pin.name}</text>}
            </>}
            {connector && (side === 'left' || side === 'right'
              ? <text className="schematic-pin-id" x={side === 'left' ? 17 : width - 17} y={y - 6} textAnchor="middle" pointerEvents="none">{pin.id}</text>
              : <text className="schematic-pin-id" x={x + 6} y={side === 'top' ? 19 : height - 11} textAnchor="start" pointerEvents="none">{pin.id}</text>)}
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
            {flagged.has(pin.id) && !wired.has(key)
              ? <path className="pin-nc" d={`M${x - 5},${y - 5}L${x + 5},${y + 5}M${x - 5},${y + 5}L${x + 5},${y - 5}`}><title>{`${key} is left unconnected on purpose`}</title></path>
              : <circle className={`pin-dot ${wired.has(key) ? 'wired' : ''} ${active ? 'active' : ''}`} cx={x} cy={y} r={3} />}
          </g>
        );
      })}
  </>;
}

/** How a sub-component is called on its box: U3A for a lettered one, as KiCad and Altium write it, else U3 · Memory. */
export const unitRef = (partId: string, name: string): string => /^[A-Z]$/.test(name) ? `${partId}${name}` : `${partId} · ${name}`;

/**
 * A part drawn as its sub-components (brief 166, S3g): one part with one footprint, its pins in several boxes, kept in a bundle —
 * a dashed frame on a faint ground with the part's name — so that a reader sees at once that the boxes are one part. Each box is
 * dragged on its own; the bundle's name drags them all.
 */
function SymbolBundle({ sym, selected, flash, wired, from, lit, hidden, onGrab, onPin, onPeek, onCode }: SymbolBoxProps) {
  const { part, layout, def } = sym;
  const bundle = layout.bundle!, units = layout.units!;
  const named = sym.title ?? part.name;
  return (
    <g className={`sym schematic-module schematic-bundled ${selected ? 'selected' : ''} ${flash ? 'agent' : ''}`} transform={`translate(${sym.x},${sym.y})`} data-part-id={part.id}>
      <title>{`${part.id} · ${part.name} · ${def.name} · one part in ${units.length} sub-components${hidden ? ` · ${hidden} free pins hidden` : ''}`}</title>
      <rect className="schematic-bundle" x={bundle.x0} y={bundle.y0} width={bundle.x1 - bundle.x0} height={bundle.y1 - bundle.y0} rx={10} pointerEvents="none" />
      <g className="schematic-bundle-label sym-drag" onPointerDown={(e) => onGrab(e)}>
        <rect className="schematic-bundle-hit" x={bundle.x0} y={bundle.y0} width={bundle.x1 - bundle.x0} height={BUNDLE.label + 6} rx={10} />
        <text className="schematic-bundle-name" x={bundle.x0 + 14} y={bundle.y0 + 22}>{part.id} · {named}</text>
        <text className="schematic-bundle-detail" x={bundle.x1 - 14} y={bundle.y0 + 22} textAnchor="end">{`one part · ${units.length} sub-components · one footprint`}</text>
      </g>
      {units.map((unit, i) => {
        const box = unit.layout, top = box.pins.some((pin) => pin.side === 'top');
        return <g key={unit.index} className="schematic-unit" transform={`translate(${unit.dx},${unit.dy})`} data-unit={unit.index}>
          <rect className="schematic-symbol-hit sym-drag" x={box.body.x0 - SCH.stub} y={box.body.y0 - 24 - (top ? SCH.stub : 0)} width={box.body.x1 - box.body.x0 + 2 * SCH.stub} height={box.body.y1 - box.body.y0 + 24 + (top ? SCH.stub : 0)} onPointerDown={(e) => onGrab(e, unit.index)} />
          <rect className="sym-body" width={box.width} height={box.height} pointerEvents="none" />
          <text className="sym-ref" x={0} y={-12 - (top ? SCH.stub : 0)} pointerEvents="none">{unitRef(part.id, unit.name)}</text>
          {!i && box.code && sym.code && onCode && <CodeLink sym={{ ...sym, layout: box }} open={onCode} />}
          {!i && sym.picture && box.picture && box.title && <UnitHeader sym={{ ...sym, layout: box }} onGrab={(e) => onGrab(e, unit.index)} onPeek={onPeek} />}
          <SymbolPins layout={box} part={part} standard={false} device={false} connector={false} header={!i && sym.picture && box.title ? SCH.header + PICTURE_BAND : SCH.header} wired={wired} from={from} lit={lit} onPin={onPin} />
        </g>;
      })}
      <rect className="schematic-symbol-selection" x={bundle.x0 - 4} y={bundle.y0 - 4} width={bundle.x1 - bundle.x0 + 8} height={bundle.y1 - bundle.y0 + 8} rx={12} />
    </g>
  );
}
