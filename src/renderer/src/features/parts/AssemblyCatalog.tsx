import { Boxes, ChevronRight } from 'lucide-react';
import { useApp } from '@/state/store';
import { AssemblyVisuals, useAssemblyAvatars } from './AssemblyAvatars';
import type { AssemblyBranch } from './assemblyCatalogModel';
import './assemblyCatalog.css';

interface Props {
  branches: AssemblyBranch[];
  selectedId?: string;
  collapsed: ReadonlySet<string>;
  searching: boolean;
  onSelect(id: string): void;
  onToggle(id: string): void;
}

export function AssemblyCatalog({ branches, selectedId, collapsed, searching, onSelect, onToggle }: Props) {
  const count = useApp((s) => s.project?.assemblies.length);
  const projectName = useApp((s) => s.project?.name);
  const openWindow = useApp((s) => s.openWindow);
  const avatars = useAssemblyAvatars();
  if (!branches.length) return (
    <div className="parts-empty">
      <Boxes size={32} />
      <h2>{count ? 'No matching assemblies' : 'No assemblies yet'}</h2>
      <p>{count ? 'Search by assembly name or ID.' : 'Add a sub-assembly to keep related parts together.'}</p>
    </div>
  );

  const renderBranches = (nodes: AssemblyBranch[]) => (
    <ul className="parts-assembly-branches">
      {nodes.map(({ assembly, children, childCount, matches }) => {
        const expanded = searching || !collapsed.has(assembly.id);
        const selected = selectedId === assembly.id;
        return <li key={assembly.id}>
          <div className="parts-assembly-node" data-selected={selected}>
            {childCount > 0 && !searching ? <button
              className="parts-assembly-toggle"
              aria-expanded={expanded}
              aria-label={`Sub-assemblies of ${assembly.name}`}
              title={expanded ? 'Collapse branch' : 'Expand branch'}
              onClick={() => onToggle(assembly.id)}
            ><ChevronRight size={12} aria-hidden="true" /></button> : <span className="parts-assembly-point" aria-hidden="true" />}
            <button
              className="parts-assembly-row"
              aria-pressed={selected}
              data-context={!matches}
              onClick={() => onSelect(assembly.id)}
              onDoubleClick={() => openWindow({ assembly: assembly.id })}
            >
              <AssemblyVisuals id={assembly.id} name={assembly.name} avatars={avatars} />
              {childCount > 0 && <small className="parts-assembly-child-count">{childCount} {childCount === 1 ? 'sub-assembly' : 'sub-assemblies'}</small>}
              <span className="mono parts-assembly-id" title={assembly.id}>{assembly.id}</span>
            </button>
          </div>
          {expanded && children.length > 0 && renderBranches(children)}
        </li>;
      })}
    </ul>
  );

  return <div className="parts-assembly-catalog" role="group" aria-label="Project assemblies">
    <div className="parts-assembly-root"><span><Boxes size={16} aria-hidden="true" /></span><strong>{projectName}</strong></div>
    {renderBranches(branches)}
  </div>;
}
