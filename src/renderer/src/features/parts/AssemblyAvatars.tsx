import { Box, Boxes } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { boardCarriers } from '@core/boardModule';
import { standardPictureUrl } from '@core/library/standard';
import { sceneKey, sceneParts } from '@/features/build/ScenePicture';
import { useApp, useLookup } from '@/state/store';
import { usePartPicture, useScenePicture } from '@/three/partPictures';
import { assemblyAvatarContents, assemblyAvatarLayout, type AssemblyAvatarItem } from './assemblyAvatarsModel';
import { assemblyContents } from './assemblyCatalogModel';
import { partSize } from './partsModel';

const assemblySize = 32;
const itemSize = 28;
const itemGap = 4;
const sceneSize: [number, number] = [64, 64];

type AssemblyScene = { parts: ReturnType<typeof sceneParts>; key: string; quantity: number };

export function useAssemblyAvatars() {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  return useMemo(() => {
    const carried = boardCarriers(project);
    const contents = assemblyAvatarContents(project, lookup, carried);
    const scenes = new Map<string, AssemblyScene>();
    const scene = (id: string): AssemblyScene => {
      const cached = scenes.get(id);
      if (cached) return cached;
      const { parts, previewIds } = assemblyContents(project, id, carried);
      const model = sceneParts(project, lookup, previewIds);
      const picture = { parts: model, key: sceneKey(model), quantity: parts.length };
      scenes.set(id, picture);
      return picture;
    };
    return { contents, scene, lookup };
  }, [project, lookup]);
}

type Avatars = ReturnType<typeof useAssemblyAvatars>;

const watchedRows = new Map<Element, (visible: boolean) => void>();
let rowObserver: IntersectionObserver | undefined;

// Offscreen rows and items hidden behind +N never start thumbnail jobs.
function useVisibleRow() {
  const [visible, setVisible] = useState(false);
  const ref = useCallback((row: HTMLSpanElement | null) => {
    if (!row) return;
    rowObserver ??= new IntersectionObserver((entries) => {
      for (const entry of entries) watchedRows.get(entry.target)?.(entry.isIntersecting);
    });
    watchedRows.set(row, setVisible);
    rowObserver.observe(row);
    return () => {
      rowObserver?.unobserve(row);
      watchedRows.delete(row);
    };
  }, []);
  return { ref, visible };
}

const partCount = (n: number) => `${n} ${n === 1 ? 'part' : 'parts'}`;

function ModelThumb({ picture, name, size }: { picture?: AssemblyScene; name: string; size: number }) {
  const url = useScenePicture(picture?.key ?? '', picture?.parts ?? null, sceneSize);
  const title = picture ? `${name}\n${partCount(picture.quantity)}` : name;
  return <span className="parts-assembly-thumb" style={{ width: size, height: size }} data-kind="assembly" title={title} aria-hidden="true">
    {url ? <img src={url} alt="" draggable={false} /> : <Boxes size={15} aria-hidden="true" />}
  </span>;
}

function MemberThumb({ item, avatars }: { item: Extract<AssemblyAvatarItem, { kind: 'part' }>; avatars: Avatars }) {
  const def = avatars.lookup(item.moduleId);
  const drawn = standardPictureUrl(item.moduleId);
  const render = usePartPicture(drawn ? undefined : def);
  const url = drawn || render;
  const dimensions = useMemo(() => def ? partSize(def) : '', [def]);
  const title = [item.name, partCount(item.quantity), dimensions.endsWith(' mm') ? dimensions : ''].filter(Boolean).join('\n');
  return <span className="parts-assembly-thumb" style={{ width: itemSize, height: itemSize }} data-kind="part" title={title}>
    {url ? <img src={url} alt="" draggable={false} /> : <Box size={13} aria-hidden="true" />}
  </span>;
}

function MemberStrip({ items, avatars }: { items: AssemblyAvatarItem[]; avatars: Avatars }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const strip = ref.current!;
    const resize = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    resize.observe(strip);
    return () => resize.disconnect();
  }, []);
  const { visible, overflow } = assemblyAvatarLayout(items.length, width, itemSize, itemGap);
  return <span className="parts-assembly-avatars" ref={ref} style={{ gap: itemGap }} aria-hidden="true">
    {items.slice(0, visible).map((item) => item.kind === 'assembly'
      ? <ModelThumb key={`assembly:${item.id}`} picture={avatars.scene(item.id)} name={item.name} size={itemSize} />
      : <MemberThumb key={`part:${item.id}`} item={item} avatars={avatars} />)}
    {overflow > 0 && <span className="parts-assembly-thumb parts-assembly-overflow" style={{ width: itemSize, height: itemSize }} title={`${overflow} more ${overflow === 1 ? 'item' : 'items'}`}>+{overflow}</span>}
  </span>;
}

export const AssemblyVisuals = memo(function AssemblyVisuals({ id, name, avatars }: { id: string; name: string; avatars: Avatars }) {
  const { ref, visible } = useVisibleRow();
  const items = avatars.contents.get(id);
  return <span className="parts-assembly-visuals" ref={ref}>
    <ModelThumb picture={visible ? avatars.scene(id) : undefined} name={name} size={assemblySize} />
    <strong title={name}>{name}</strong>
    {visible && !!items?.length && <MemberStrip items={items} avatars={avatars} />}
  </span>;
});
