import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isInside } from '@core/assembly';
import { PART_GROUPS, groupOf } from '@core/groups';
import { useApp, useLookup } from '@/state/store';
import { AssemblyRow } from './AssemblyRow';
import { GroupRow } from './GroupRow';
import { PartRow } from './PartRow';
import { groupKey, pathToAssembly, pathToPart, treeRows, type PartFacts } from './treeModel';
import { useTreeDrop } from './useTreeDrop';
import './outline.css';

/**
 * The robot's outline (brief 52): the five standard groups first; a group opens onto its
 * sub-assemblies and parts. Click selects, double-click a sub-assembly opens it, drag
 * rows to reorganise — onto a sub-assembly to move them there, onto a group to change
 * what a part counts as.
 */
export function AssemblyTree() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const focus = useApp((s) => s.focusAssembly);
  const agentTouched = useApp((s) => s.agentTouched);
  const groupView = useApp((s) => s.groupView);
  const setGroupView = useApp((s) => s.setGroupView);
  const lookup = useLookup();
  const drop = useTreeDrop();

  // What is unfolded; everything starts folded, and whatever gets selected is unfolded to.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [flash, setFlash] = useState<string[]>([]);
  const facts = useMemo<PartFacts>(
    () => ({ groupOf: (part) => groupOf(part, lookup(part.moduleId)), isFastener: (part) => lookup(part.moduleId)?.category === 'fastener' }),
    [lookup],
  );
  const rows = useMemo(() => treeRows(project, open, facts), [project, open, facts]);
  const primary = selection[selection.length - 1];
  const selectedRow = useRef<HTMLDivElement>(null);
  const shown = useRef(rows);
  shown.current = rows;

  useEffect(() => {
    const part = project.parts.find((p) => p.id === primary);
    // A sub-assembly is listed under several groups: it is unfolded to only when none of its rows is in view.
    const lost = selectedAssembly && project.assemblies.some((a) => a.id === selectedAssembly) && !shown.current.some((r) => r.kind === 'assembly' && r.assembly.id === selectedAssembly);
    const keys = part ? pathToPart(project, part, facts) : lost ? pathToAssembly(project, selectedAssembly, facts) : [];
    setOpen((now) => (keys.every((k) => now.has(k)) ? now : new Set([...now, ...keys])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primary, selectedAssembly]);

  useEffect(() => {
    // scrollIntoView returns a Promise in current Chromium — it must not leak out of the effect.
    selectedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [primary, rows.length]);

  useEffect(() => {
    // Only for what is left of the flash: an outline opened later must not flash an old change again.
    const left = 1600 - (Date.now() - agentTouched.at);
    if (!agentTouched.ids.length || left <= 0) return;
    setFlash(agentTouched.ids);
    const t = window.setTimeout(() => setFlash([]), left);
    return () => window.clearTimeout(t);
  }, [agentTouched]);

  const toggle = (key: string) => {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  };
  const dimmed = PART_GROUPS.filter((g) => groupView[g] && groupView[g] !== 'shown');

  return (
    <div className="panel" style={{ flex: 1 }} onDragOver={(e) => drop.allow(e, { assembly: '' })} onDragLeave={drop.leave} onDrop={(e) => drop.drop(e, { assembly: '' })}>
      <div className={`panel-head ${drop.isOver({ assembly: '' }) ? 'drop-target' : ''}`}>
        Robot
        <span className="count">{project.parts.length} parts</span>
        {dimmed.length > 0 && (
          <button className="tree-reset" title="Show every group again" onClick={() => dimmed.forEach((g) => setGroupView(g, 'shown'))}>
            Show all
          </button>
        )}
      </div>
      <div className="panel-body">
        {rows.map((row) => {
          if (row.kind === 'group') return <GroupRow key={row.group} group={row.group} count={row.count} open={row.open} drop={drop} onToggle={() => toggle(groupKey(row.group))} />;
          if (row.kind === 'assembly') return <AssemblyRow key={row.key} assembly={row.assembly} depth={row.depth} partCount={row.partCount} open={row.open} drop={drop} onToggle={() => toggle(row.key)} />;
          if (row.kind === 'fasteners') {
            return (
              <div key={row.key} className="tree-item" style={{ paddingLeft: 10 + row.depth * 14 }} onClick={() => toggle(row.key)} title="Screws, nuts and standoffs of this level">
                <button className="icon-btn sm twisty">{row.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</button>
                <span className="name">Screws and nuts</span>
                <span className="muted small">{row.ids.length}</span>
              </div>
            );
          }
          const { part } = row;
          const unseen = part.visible === false || groupView[facts.groupOf(part)] === 'hidden' || !isInside(project, part, focus);
          return <PartRow key={part.id} part={part} depth={row.depth} mated={row.mated} flashing={flash.includes(part.id)} unseen={unseen} drop={drop} rowRef={part.id === primary ? selectedRow : undefined} />;
        })}
        {!project.parts.length && !project.assemblies.length && <div className="bottom-empty">Nothing here yet. “Add” below brings in the first part — or ask an agent to build the robot.</div>}
      </div>
    </div>
  );
}
