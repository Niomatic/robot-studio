import type { PointerEvent as ReactPointerEvent } from 'react';
import { footprintSize } from '@core/geometry';
import { PCB_RULES, type PcbPad, type RatsLine } from '@core/pcb';
import type { Issue, ModuleLookup, PcbSide, Project, Vec2 } from '@core/types';
import { netColor } from '@/ui/netColor';
import type { Draft } from '@/features/board/useRouting';

const line = (points: Vec2[]) => points.map((p) => p.join(',')).join(' ');

interface BoardSheetProps {
  /** The project as it is drawn — a footprint being dragged is already at its temporary place. */
  project: Project;
  lookup: ModuleLookup;
  pads: PcbPad[];
  rats: RatsLine[];
  /** Layers that are shown. */
  shown: Record<PcbSide, boolean>;
  selection: string[];
  /** The selected trace or via. */
  copper: string | null;
  draft: Draft | null;
  cursor: Vec2 | null;
  draftWidth: number;
  /** Where the fabrication rules are broken. */
  marks: Issue[];
  /** Screen pixels per mm, for things that keep their size on screen. */
  scale: number;
  onBackground(e: ReactPointerEvent): void;
  onFootprint(e: ReactPointerEvent, partId: string): void;
  onPad(pad: PcbPad): void;
  onCopper(id: string): void;
}

/** The board as it is drawn: outline, copper on both layers, footprints, pads, open connections. */
export function BoardSheet({ project, lookup, pads, rats, shown, selection, copper, draft, cursor, draftWidth, marks, scale, onBackground, onFootprint, onPad, onCopper }: BoardSheetProps) {
  const { pcb } = project;
  const netName = (id: string) => project.nets.find((n) => n.id === id)?.name ?? '';
  const hold = (e: ReactPointerEvent) => e.stopPropagation();

  return (
    <>
      <rect x={-3000} y={-3000} width={6000} height={6000} fill="url(#pcb-grid)" onPointerDown={onBackground} />
      <rect className="board-outline" x={0} y={0} width={pcb.width} height={pcb.height} rx={1.5} onPointerDown={onBackground} />
      <text x={0} y={-1.6} fill="var(--text-3)" fontSize={2.2} fontFamily="var(--mono)">
        {pcb.width} × {pcb.height} mm
      </text>

      {/* Bottom copper under top copper, as on the real board seen from above. */}
      {(['bottom', 'top'] as const).map(
        (side) =>
          shown[side] &&
          pcb.traces
            .filter((t) => t.layer === side)
            .map((t) => (
              <polyline key={t.id} className={`trace ${t.layer} ${copper === t.id ? 'selected' : ''}`} points={line(t.points)} strokeWidth={t.width} onPointerDown={hold} onClick={() => onCopper(t.id)}>
                <title>{`${netName(t.netId)} · ${t.layer} copper · ${t.width} mm`}</title>
              </polyline>
            )),
      )}

      {project.parts.map((part) => {
        const pl = pcb.placements[part.id];
        const def = pl && lookup(part.moduleId);
        if (!pl || !def) return null;
        const size = footprintSize(def);
        const turned = pl.rotation % 180 !== 0;
        const [w, h] = turned ? [size.height, size.width] : [size.width, size.height];
        // Small footprints carry their designator above the outline so it does not cover the pads.
        const refY = Math.min(w, h) < 12 ? pl.y - h / 2 - 1.5 : pl.y;
        return (
          <g key={part.id} className={`fp ${selection.includes(part.id) ? 'selected' : ''} ${pl.side}`}>
            <g transform={`translate(${pl.x},${pl.y}) rotate(${-pl.rotation})`}>
              <rect className="fp-body" x={-size.width / 2} y={-size.height / 2} width={size.width} height={size.height} rx={0.6} onPointerDown={(e) => onFootprint(e, part.id)}>
                <title>{`${part.id} · ${part.name}`}</title>
              </rect>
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
            r={PCB_RULES.padDiameter / 2}
            fill={pad.net ? netColor(pad.net) : 'var(--pad-idle)'}
            opacity={draft && pad.netId !== draft.netId ? 0.3 : 1}
            onPointerDown={hold}
            onClick={(e) => {
              e.stopPropagation();
              onPad(pad);
            }}
          >
            <title>{`${pad.partId}.${pad.pinId}${pad.net ? ` · ${pad.net}` : ' · not wired'}`}</title>
          </circle>
          <circle className="pad-hole" cx={pad.x} cy={pad.y} r={PCB_RULES.padDrill / 2} />
        </g>
      ))}

      {pcb.vias.map((v) => (
        <g key={v.id} className={`via ${copper === v.id ? 'selected' : ''}`} onPointerDown={hold} onClick={() => onCopper(v.id)}>
          <circle className="via-ring" cx={v.at[0]} cy={v.at[1]} r={v.diameter / 2} />
          <circle className="pad-hole" cx={v.at[0]} cy={v.at[1]} r={v.drill / 2} />
          <title>{`Via · ${netName(v.netId)} · joins top and bottom copper`}</title>
        </g>
      ))}

      {rats.map((l, i) => (
        <line key={i} className="rats" x1={l.from[0]} y1={l.from[1]} x2={l.to[0]} y2={l.to[1]} stroke={netColor(l.net)} strokeWidth={Math.max(0.1, 1.1 / scale)} />
      ))}

      {draft?.stretches.map((s, i) => (
        <polyline key={i} className={`trace-draft ${s.layer}`} points={line(i === draft.stretches.length - 1 && cursor ? [...s.points, cursor] : s.points)} strokeWidth={draftWidth} />
      ))}
      {draft?.stretches.slice(0, -1).map((s, i) => (
        <circle key={i} className="via-ring" cx={s.points[s.points.length - 1][0]} cy={s.points[s.points.length - 1][1]} r={PCB_RULES.viaDiameter / 2} />
      ))}

      {marks.map((issue, i) => (
        <g key={i} className="drc-mark" transform={`translate(${issue.board![0]},${issue.board![1]})`}>
          <circle r={9 / scale} />
          <circle r={2.5 / scale} className="dot" />
          <title>{issue.message}</title>
        </g>
      ))}
    </>
  );
}
