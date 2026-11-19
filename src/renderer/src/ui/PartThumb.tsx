import { useMemo, type ReactNode } from 'react';
import { standardPictureUrl } from '@core/library/standard';
import type { ModuleDef } from '@core/types';
import { useApp } from '@/state/store';
import { usePartPicture } from '@/three/partPictures';
import '@/ui/partThumb.css';

/**
 * A small picture of a part in a list (the Build place's Buy and Make sheets): what it looks like, so a row is
 * recognised before it is read. The project's own picture of it where it has one (a board's or a module's photo,
 * set on the schematic), a standard component's drawn picture, else the part itself drawn in 3D.
 */
export function PartThumb({ def, size = 40, fallback, title }: { def?: ModuleDef; size?: number; fallback?: ReactNode; title?: string }) {
  const own = useOwnPicture(def);
  const drawn = standardPictureUrl(def?.id ?? '');
  const rendered = usePartPicture(own || drawn ? undefined : def);
  const url = own || drawn || rendered;
  return (
    <span className={`pt-thumb ${url ? '' : rendered === null ? 'busy' : 'none'} ${own ? 'photo' : ''}`} style={{ width: size, height: size }} title={title}>
      {url ? <img src={url} alt="" draggable={false} /> : rendered === null ? null : fallback}
    </span>
  );
}

/** The picture the project gives a part of this module (its schematic avatar's image), or a board's for the board it makes. */
function useOwnPicture(def: ModuleDef | undefined): string | undefined {
  const parts = useApp((s) => s.project?.parts);
  const boards = useApp((s) => s.project?.boards);
  const byModule = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of parts ?? []) {
      const image = p.schematicAppearance?.imageDataUrl;
      if (image && !map.has(p.moduleId)) map.set(p.moduleId, image);
    }
    return map;
  }, [parts]);
  if (!def) return undefined;
  if (def.board) return boards?.find((b) => b.id === def.board!.id)?.appearance?.imageDataUrl ?? undefined;
  return byModule.get(def.id);
}
