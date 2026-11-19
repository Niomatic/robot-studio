import { Boxes, Copy, Folder, FolderTree, Hammer, Info, LogIn, LogOut, ShoppingBag, Trash2, Ungroup, Weight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { assemblyPath, childAssemblies, partsIn, subtreeIds } from '@core/assembly';
import { buildBom, totalMass } from '@core/checks';
import { groupOf } from '@core/groups';
import type { Assembly } from '@core/types';
import { assemblyLabel } from '@/ui/assemblyLabel';
import { dispatch, useApp, useLookup } from '@/state/store';
import { Block, GroupBar, Stat } from './blocks';
import { DetailsBody, DetailsHead, DetailsTabs } from './DetailsFrame';
import { groupCounts, massText, tabShown } from './detailsModel';
import { Hierarchy } from './Hierarchy';

const TABS = [
  { id: 'overview' as const, label: 'Overview', icon: <Info size={14} />, title: 'What is in it' },
  // Its hierarchy — each level with its Edit, and the sub-assemblies right under it — is a tab, not a block over every tab (brief 201).
  { id: 'placement' as const, label: 'Hierarchy', icon: <FolderTree size={14} />, title: 'Where it sits in the robot — each level with its Edit —, what is right under it; copying and removing it' },
];

/** The details of a sub-assembly selected as a whole: what is in it, by number and by group, and how it is organised. */
export function AssemblyDetails({ assembly }: { assembly: Assembly }) {
  const project = useApp((s) => s.project)!;
  const focus = useApp((s) => s.focusAssembly);
  const setFocus = useApp((s) => s.setFocusAssembly);
  const selectAssembly = useApp((s) => s.selectAssembly);
  const asked = useApp((s) => s.detailsTab);
  const setDetails = useApp((s) => s.setDetails);
  const lookup = useLookup();
  const [description, setDescription] = useState(assembly.description ?? '');
  useEffect(() => setDescription(assembly.description ?? ''), [assembly.description, assembly.id]);

  const tab = tabShown(['overview', 'placement'], asked) as 'overview' | 'placement';
  const parts = useMemo(() => partsIn(project, assembly.id), [project, assembly.id]);
  const bom = useMemo(() => buildBom(project, lookup, assembly.id), [project, lookup, assembly.id]);
  const count = (sourcing: 'buy' | 'make') => bom.filter((l) => l.sourcing === sourcing).reduce((n, l) => n + l.quantity, 0);
  const groups = useMemo(() => groupCounts(parts, (p) => groupOf(p, lookup(p.moduleId))), [parts, lookup]);
  const inside = subtreeIds(project, assembly.id);
  const opened = focus === assembly.id;
  const parent = assemblyPath(project, assembly.parentId);

  const duplicate = async () => {
    const r = await dispatch<{ id: string }>({ type: 'assembly.duplicate', id: assembly.id });
    if (r) selectAssembly(r.id);
  };

  return (
    <>
      <DetailsHead
        icon={<Folder size={19} />}
        tint="var(--accent)"
        name={assembly.name}
        onRename={(name) => void dispatch({ type: 'assembly.update', id: assembly.id, name })}
        sub={
          <>
            <span className="path">Sub-assembly{parent.length ? ` in ${parent.map((a) => a.name).join(' › ')}` : ''}</span>
            <span className="badge">{assembly.id}</span>
          </>
        }
      />
      <DetailsTabs tabs={TABS} tab={tab} onPick={(id) => setDetails(true, id)} />
      <DetailsBody of={`${assembly.id}/${tab}`}>
        {tab === 'overview' ? (
          <>
            <textarea
              className="input dt-describe"
              rows={2}
              value={description}
              placeholder="What this sub-assembly does"
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              onBlur={() => description !== (assembly.description ?? '') && void dispatch({ type: 'assembly.update', id: assembly.id, description })}
            />
            <button className="btn primary block" title="Show only this sub-assembly in the 3D view; the rest becomes a faint ghost" onClick={() => setFocus(opened ? null : assembly.id)}>
              {opened ? <LogOut size={14} /> : <LogIn size={14} />}
              {opened ? 'Back to the whole robot' : 'Open this sub-assembly'}
            </button>
            <div className="dt-stats">
              <Stat icon={<Boxes size={12} />} label="Parts" value={parts.length} sub={inside.length > 1 ? `in ${inside.length - 1} nested` : 'none nested'} />
              <Stat icon={<ShoppingBag size={12} />} label="To buy" value={count('buy')} sub="standard parts" />
              <Stat icon={<Hammer size={12} />} label="To make" value={count('make')} sub="custom parts" />
            </div>
            <Block title="What it is made of" right={<><Weight size={12} /> {massText(totalMass(bom))}</>}>
              {parts.length ? <GroupBar counts={groups} /> : <p className="dt-note">Nothing in it yet: drag parts onto it in the outline, or add them into it.</p>}
            </Block>
            <p className="dt-note">Its gizmo in the 3D view moves everything in it together.</p>
          </>
        ) : (
          <>
            <Block title="Where it sits" right="Edit opens it in a window of its own">
              <Hierarchy of={{ assembly: assembly.id }} />
            </Block>
            <Block title="Belongs to">
              <select className="input" value={assembly.parentId ?? ''} onChange={(e) => void dispatch({ type: 'assembly.update', id: assembly.id, parentId: e.target.value || null })}>
                <option value="">Robot (top level)</option>
                {project.assemblies
                  .filter((a) => !inside.includes(a.id))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {assemblyLabel(project, a.id)}
                    </option>
                  ))}
              </select>
            </Block>
            <Block title="Copy">
              <button className="btn block" title="A second one beside it, with every part, nested sub-assembly, mate and connection inside" onClick={() => void duplicate()}>
                <Copy size={14} /> Duplicate with everything inside
              </button>
              <p className="dt-note">The copy is its own: changing it leaves this one as it is.</p>
            </Block>
            <Block title="Remove">
              <div className="row">
                <button className="btn grow" title="Keep the parts; they move up one level" onClick={() => void dispatch({ type: 'assembly.remove', id: assembly.id })}>
                  <Ungroup size={14} /> Dissolve
                </button>
                <button
                  className="btn danger grow"
                  title="Delete this sub-assembly and every part in it"
                  disabled={childAssemblies(project, assembly.id).length + parts.length === 0}
                  onClick={() => void dispatch({ type: 'assembly.remove', id: assembly.id, deleteParts: true })}
                >
                  <Trash2 size={14} /> Delete with parts
                </button>
              </div>
              <p className="dt-note">Dissolving keeps its parts, one level up. Both can be undone.</p>
            </Block>
          </>
        )}
      </DetailsBody>
    </>
  );
}
