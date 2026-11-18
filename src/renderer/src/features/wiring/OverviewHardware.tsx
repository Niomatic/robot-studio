import type { MouseEvent, PointerEvent } from 'react';
import type { ResolvedSchematicAppearance, SchematicAppearanceTarget } from '@core/schematicAppearance';
import { HardwareAvatar } from './HardwareAvatar';
import { overviewGeometry, type OverviewNode } from './overviewLayout';

interface Props {
  node: OverviewNode;
  appearance: ResolvedSchematicAppearance;
  detail?: string;
  moving?: boolean;
  open(): void;
  begin?(node: OverviewNode, event: PointerEvent<SVGGElement>): void;
  allowOpen?(event: MouseEvent<SVGGElement>): boolean;
  customize?(target: SchematicAppearanceTarget): void;
}

/** Image, controls and every caption use the same measured envelope as the router. */
export function OverviewHardware({ node, appearance, detail, moving, open, begin, allowOpen, customize }: Props) {
  const geometry = overviewGeometry({ ...node, detail: node.detail ?? detail });
  const { size, nameLines, detailLines, nameY, detailY, emptyY, eyebrowY } = geometry;
  const target: SchematicAppearanceTarget = node.kind === 'board' ? { kind: 'board', id: node.boardId! } : { kind: 'group', id: node.kind };
  return <g className={`system-hardware ${moving ? 'is-dragging' : ''}`} data-nav={node.kind === 'board' ? `board:${node.boardId}` : `group:${node.kind}`} transform={`translate(${node.x},${node.y})`}>
    <g role="button" tabIndex={0} aria-label={`Open ${node.name}; drag to arrange`} onPointerDown={(event) => begin?.(node, event)} onClick={(event) => { if (!allowOpen || allowOpen(event)) open(); }} onKeyDown={(event) => { if (!moving && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); open(); } }}>
      <title>{`${node.name} · ${node.detail ?? detail ?? ''}`}</title>
      <rect x={-size / 2} y={-size / 2} width={size} height={size} fill="transparent" pointerEvents="all" />
      <ellipse className="system-hardware-halo" cy={16} rx={size * 0.57} ry={size * 0.37} />
      <text className="system-hardware-eyebrow" textAnchor="middle" y={eyebrowY}>{geometry.eyebrow}</text>
      <foreignObject x={-size / 2} y={-size / 2} width={size} height={size} className="system-avatar-object"><HardwareAvatar appearance={appearance} size={size} /></foreignObject>
      <text className="system-hardware-name" textAnchor="middle" y={nameY}>{nameLines.map((line, index) => <tspan key={index} x={0} dy={index ? 21 : 0}>{line}</tspan>)}</text>
      <text className="system-hardware-detail" textAnchor="middle" y={detailY}>{detailLines.map((line, index) => <tspan key={index} x={0} dy={index ? 18 : 0}>{line}</tspan>)}</text>
      {!node.parts.length && <text className="system-hardware-empty" textAnchor="middle" y={emptyY}>No devices yet</text>}
    </g>
    {customize && <g className="system-avatar-customize" role="button" tabIndex={0} aria-label={`Customize ${node.name} avatar`} transform={`translate(${size / 2 - 12},${size / 2 - 22})`} onClick={() => customize(target)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); customize(target); } }}><title>Customize avatar</title><rect width={25} height={25} rx={8} /><path d="m7 17 1-5 7-7 4 4-7 7-5 1Zm6-10 4 4" /></g>}
  </g>;
}
