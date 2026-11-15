import { standardPictureUrl } from '@core/library/standard';
import { PASSIVE_PICTURE } from '@core/schematic';
import type { Sym } from '@/features/wiring/wiringModel';

const SIZE = 232;

/**
 * A unit's picture shown large while the pointer is on its avatar (brief 121): a card over the avatar, the
 * same size on screen at any zoom, with the unit's title and what it is. It never takes the pointer.
 */
export function AvatarPeek({ sym, scale }: { sym: Sym; scale: number }) {
  // A unit's avatar, or the small picture of a standard component.
  const standard = sym.def.schematicSymbol ? standardPictureUrl(sym.def.id) : undefined;
  const at = sym.layout.picture ?? (standard ? PASSIVE_PICTURE : undefined);
  const picture = sym.picture ?? standard;
  if (!at || !picture) return null;
  return <g className="schematic-avatar-peek" pointerEvents="none" transform={`translate(${sym.x + at.x0 - 6},${sym.y + at.y0 - 6}) scale(${1 / scale})`}>
    <foreignObject width={SIZE + 24} height={SIZE + 80}>
      <div className="schematic-avatar-peek-card">
        <img className={standard ? 'component' : undefined} src={picture} alt="" width={SIZE} height={standard ? SIZE * 0.75 : SIZE} />
        <strong>{sym.title ?? sym.part.name}</strong>
        <span>{sym.part.id}{sym.detail ? ` · ${sym.detail}` : standard && sym.part.name !== sym.def.name ? ` · ${sym.def.name}` : ''}</span>
      </div>
    </foreignObject>
  </g>;
}
