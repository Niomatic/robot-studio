import { ChevronDown, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { partIdsInside, subtreeIds } from '@core/assembly';
import { PART_GROUPS, groupOf } from '@core/groups';
import { partKind } from '@core/schematicAppearance';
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
 * what a part counts as. `root` lists one sub-assembly alone, in the window that edits it (brief 175).
 * Its rows are memoized: a click draws the rows that changed, not the list.
 */
export function AssemblyTree({ root }: { root?: string }) {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const opened = useApp((s) => s.focusAssembly);
  const agentTouched = useApp((s) => s.agentTouched);
  const groupView = useApp((s) => s.groupView);
  const setGroupView = useApp((s) => s.setGroupView);
  const lookup = useLookup();
  // An electrical part's icon may come from its schematic group (brief 193): the rows follow it.
  const groups = useMemo(() => ({ schematicAppearance: project.schematicAppearance }), [project.schematicAppearance]);
  const drop = useTreeDrop();
  const rootAssembly = root ? project.assemblies.find((a) => a.id === root) : undefined;

  // What is unfolded; everything starts folded, and whatever gets selected is unfolded to.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [flash, setFlash] = useState<string[]>([]);
  const facts = useMemo<PartFacts>(
    () => ({
      groupOf: (part) => groupOf(part, lookup(part.moduleId)),
      isFastener: (part) => lookup(part.moduleId)?.category === 'fastener',
      isBoard: (part) => !!lookup(part.moduleId)?.board,
      hardwareOf: (part) => partKind(groups, lookup, part),
    }),
    [lookup, groups],
  );
  const rows = useMemo(() => treeRows(project, open, facts, root), [project.parts, project.assemblies, project.mates, open, facts, root]);
  // The sub-assembly the views are opened on; in a window of one sub-assembly, anything outside it means that sub-assembly.
  const focus = useMemo(() => (root ? (opened && subtreeIds(project, root).includes(opened) ? opened : root) : opened), [project.assemblies, root, opened]);
  const inFocus = useMemo(() => partIdsInside(project, focus), [project.parts, project.assemblies, focus]);
  const primary = selection[selection.length - 1];
  const selectedRow = useRef<HTMLDivElement>(null);
  const shown = useRef(rows);
  shown.current = rows;
  const unfolded = useRef(open);
  unfolded.current = open;
  const count = useMemo(() => rows.reduce((n, row) => n + (row.kind === 'group' ? row.count : 0), 0), [rows]);

  useEffect(() => {
    const part = project.parts.find((p) => p.id === primary);
    // A sub-assembly is listed under several groups: it is unfolded to only when none of its rows is in view.
    const lost = selectedAssembly && project.assemblies.some((a) => a.id === selectedAssembly) && !shown.current.some((r) => r.kind === 'assembly' && r.assembly.id === selectedAssembly);
    const keys = part ? pathToPart(project, part, facts) : lost ? pathToAssembly(project, selectedAssembly, facts) : [];
    // Asked only when something has to unfold: a click on a part that is in view sets nothing.
    if (!keys.every((k) => unfolded.current.has(k))) setOpen((now) => new Set([...now, ...keys]));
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

  // The same function for the life of the outline: a row that is given it is not drawn again for it.
  const toggle = useCallback(
    (key: string) =>
      setOpen((now) => {
        const next = new Set(now);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
    [],
  );
  const dimmed = PART_GROUPS.filter((g) => groupView[g] && groupView[g] !== 'shown');
  // Dropped on the panel itself, a row goes to the top of what the panel lists.
  const top = { assembly: root ?? '' };

  return (
    <div className="panel" style={{ flex: 1 }} onDragOver={(e) => drop.act.allow(e, top)} onDragLeave={drop.act.leave} onDrop={(e) => drop.act.drop(e, top)}>
      <div className={`panel-head ${drop.isOver(top) ? 'drop-target' : ''}`}>
        {rootAssembly ? rootAssembly.name : 'Robot'}
        {/* What the rows hold: a circuit board counts once, with what it carries (brief 189). */}
        <span className="count">{count} parts</span>
        {dimmed.length > 0 && (
          <button className="tree-reset" title="Show every group again" onClick={() => dimmed.forEach((g) => setGroupView(g, 'shown'))}>
            Show all
          </button>
        )}
      </div>
      <div className="panel-body workspace-dock-scroll">
        {rows.map((row) => {
          if (row.kind === 'group') return <GroupRow key={row.group} group={row.group} count={row.count} open={row.open} over={drop.isOver({ group: row.group })} drop={drop.act} rowKey={groupKey(row.group)} onToggle={toggle} />;
          if (row.kind === 'assembly') return <AssemblyRow key={row.key} assembly={row.assembly} depth={row.depth} partCount={row.partCount} open={row.open} over={drop.isOver({ assembly: row.assembly.id })} drop={drop.act} rowKey={row.key} onToggle={toggle} />;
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
          const unseen = part.visible === false || groupView[facts.groupOf(part)] === 'hidden' || (!!inFocus && !inFocus.has(part.id));
          const holdsPrimary = part.id === primary || !!row.carries?.includes(primary);
          return <PartRow key={part.id} part={part} depth={row.depth} mated={row.mated} board={row.board} carries={row.carries} hardware={row.hardware} tone={`var(--group-${facts.groupOf(part)})`} flashing={flash.includes(part.id)} unseen={unseen} drop={drop.act} rowRef={holdsPrimary ? selectedRow : undefined} />;
        })}
        {!project.parts.length && !project.assemblies.length && <div className="bottom-empty">Nothing here yet. “Add” below brings in the first part — or ask an agent to build the robot.</div>}
      </div>
    </div>
  );
}
