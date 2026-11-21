import { ArrowUpRight, Boxes, ChevronRight, PencilRuler } from 'lucide-react';
import { useMemo } from 'react';
import { assemblyPath, childAssemblies, subtreeIds } from '@core/assembly';
import { GROUP_INFO, groupOf } from '@core/groups';
import { partKind } from '@core/schematicAppearance';
import type { Assembly } from '@core/types';
import { sceneKey, sceneParts } from '@/features/build/ScenePicture';
import { useApp, useLookup } from '@/state/store';
import { useScenePicture } from '@/three/partPictures';
import { GroupIcon } from '@/ui/GroupIcon';
import { PART_KIND_LABEL, PartKindIcon } from '@/ui/PartKindIcon';
import { assemblyContents } from './assemblyCatalogModel';

const pictureSize: [number, number] = [720, 440];

export function AssemblySummary({ assembly, onSelect, onShow }: { assembly?: Assembly; onSelect(id: string): void; onShow(ids: string[]): void }) {
  if (!assembly) return <aside className="parts-summary parts-summary-empty"><Boxes size={32} /><p>Select an assembly to see what it contains.</p></aside>;
  return <SelectedAssembly key={assembly.id} assembly={assembly} onSelect={onSelect} onShow={onShow} />;
}

function SelectedAssembly({ assembly, onSelect, onShow }: { assembly: Assembly; onSelect(id: string): void; onShow(ids: string[]): void }) {
  const project = useApp((s) => s.project)!;
  const openWindow = useApp((s) => s.openWindow);
  const lookup = useLookup();
  const { parts, previewIds } = useMemo(() => assemblyContents(project, assembly.id), [project, assembly.id]);
  const scene = useMemo(() => sceneParts(project, lookup, previewIds), [project, lookup, previewIds]);
  const preview = useScenePicture(sceneKey(scene), scene, pictureSize);
  const parentPath = [project.name, ...assemblyPath(project, assembly.parentId).map(({ name }) => name)].join(' › ');
  const children = childAssemblies(project, assembly.id);
  const directParts = parts.filter((part) => part.assemblyId === assembly.id);

  return (
    <aside className="parts-summary workspace-dock-scroll" aria-label="Selected assembly">
      <div className="parts-summary-head">
        <div className="parts-eyebrow">Selected assembly</div>
        <h2>{assembly.name}</h2>
        <p>{parentPath}</p>
      </div>
      <div className="parts-summary-preview parts-assembly-preview">
        {preview ? <img src={preview} alt={`${assembly.name} assembled`} /> : <Boxes size={48} aria-hidden="true" />}
      </div>
      <div className="parts-summary-body parts-assembly-body">
        {assembly.description && <p className="parts-description">{assembly.description}</p>}
        <dl className="parts-facts">
          <div><dt>Parts</dt><dd>{parts.length}</dd></div>
          <div><dt>Nested assemblies</dt><dd>{subtreeIds(project, assembly.id).length - 1}</dd></div>
        </dl>
        <div className="parts-summary-actions">
          <button className="btn primary" onClick={() => openWindow({ assembly: assembly.id })}><PencilRuler size={14} /> Edit assembly</button>
          {parts.length > 0 && <button className="parts-text-button" onClick={() => onShow(parts.map(({ id }) => id))}>Show in robot <ArrowUpRight size={13} /></button>}
        </div>
        <section className="parts-assembly-contents" aria-label="Assembly contents">
          <h3>Contents</h3>
          {children.length + directParts.length === 0 && <p className="parts-description">This assembly is empty.</p>}
          <ul>
            {children.map((child) => <li key={child.id}>
              <button className="parts-assembly-content" onClick={() => onSelect(child.id)}>
                <Boxes size={15} className="parts-assembly-icon" /> <strong>{child.name}</strong><ChevronRight size={13} />
              </button>
            </li>)}
            {directParts.map((part) => {
              const def = lookup(part.moduleId);
              const kind = def?.board ? 'board' : partKind(project, lookup, part);
              const group = groupOf(part, def);
              return <li key={part.id} className="parts-assembly-content">
                {kind ? <PartKindIcon kind={kind} size={15} /> : <GroupIcon group={group} size={15} />}
                <strong>{part.name}</strong><small title={part.id}>{kind ? PART_KIND_LABEL[kind] : GROUP_INFO[group].label}</small>
              </li>;
            })}
          </ul>
        </section>
      </div>
    </aside>
  );
}
