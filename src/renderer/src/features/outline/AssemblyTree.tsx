import { ChevronDown, ChevronRight, Eye, EyeOff, Folder, FolderOpen, FolderPlus, Link2, LogIn, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { isInside } from '@core/assembly';
import { GROUP_INFO, groupOf } from '@core/groups';
import type { Assembly, PartInstance } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { pathTo, treeRows } from '@/features/outline/treeModel';
import { GroupIcon } from '@/ui/GroupIcon';

const PART = 'application/x-rs-parts';
const ASSEMBLY = 'application/x-rs-assembly';
/** Drop target id for "directly under the robot". */
const ROOT = '';

/**
 * The robot's hierarchy: sub-assemblies with their parts. Click selects, double-click a
 * sub-assembly opens it (drills the views into it), drag rows to reorganise.
 */
export function AssemblyTree() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedAssembly = useApp((s) => s.selectedAssembly);
  const focus = useApp((s) => s.focusAssembly);
  const select = useApp((s) => s.select);
  const selectAssembly = useApp((s) => s.selectAssembly);
  const setFocus = useApp((s) => s.setFocusAssembly);
  const agentTouched = useApp((s) => s.agentTouched);
  const groupView = useApp((s) => s.groupView);

  const lookup = useLookup();
  // What is unfolded; everything starts folded, and whatever gets selected is unfolded to.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [flash, setFlash] = useState<string[]>([]);
  const isFastener = useCallback((part: PartInstance) => lookup(part.moduleId)?.category === 'fastener', [lookup]);
  const rows = useMemo(() => treeRows(project, open, isFastener), [project, open, isFastener]);
  const primary = selection[selection.length - 1];
  const selectedRow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const part = project.parts.find((p) => p.id === primary);
    const parent = project.assemblies.find((a) => a.id === selectedAssembly)?.parentId;
    const keys = part ? pathTo(project, part, isFastener) : parent ? pathTo(project, { assemblyId: parent } as PartInstance, () => false) : [];
    setOpen((now) => (keys.every((k) => now.has(k)) ? now : new Set([...now, ...keys])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primary, selectedAssembly]);

  useEffect(() => {
    // scrollIntoView returns a Promise in current Chromium — it must not leak out of the effect.
    selectedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [primary, rows.length]);

  useEffect(() => {
    if (!agentTouched.ids.length) return;
    setFlash(agentTouched.ids);
    const t = window.setTimeout(() => setFlash([]), 1600);
    return () => window.clearTimeout(t);
  }, [agentTouched]);

  const toggle = (id: string) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    setOpen(next);
  };

  /** New sub-assembly: wraps the selected parts if there are any, else an empty one where the user is. */
  const createAssembly = async () => {
    const r = await dispatch<{ id: string }>({
      type: 'assembly.create',
      ...(selection.length ? { partIds: selection } : {}),
      ...(selectedAssembly ?? focus ? { parentId: (selectedAssembly ?? focus)! } : {}),
    });
    if (r) selectAssembly(r.id);
  };

  // ───────── drag and drop: parts into sub-assemblies, sub-assemblies into each other ─────────

  const dragPart = (e: DragEvent, part: PartInstance) => {
    e.dataTransfer.setData(PART, JSON.stringify(selection.includes(part.id) ? selection : [part.id]));
    e.dataTransfer.effectAllowed = 'move';
  };
  const dragAssembly = (e: DragEvent, a: Assembly) => {
    e.dataTransfer.setData(ASSEMBLY, a.id);
    e.dataTransfer.effectAllowed = 'move';
  };
  const allow = (e: DragEvent, target: string) => {
    if (!e.dataTransfer.types.includes(PART) && !e.dataTransfer.types.includes(ASSEMBLY)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropOn(target);
  };
  const drop = (e: DragEvent, target: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropOn(null);
    const parts = e.dataTransfer.getData(PART);
    const assembly = e.dataTransfer.getData(ASSEMBLY);
    if (parts) void dispatch({ type: 'assembly.assign', partIds: JSON.parse(parts) as string[], assemblyId: target || null });
    else if (assembly && assembly !== target) void dispatch({ type: 'assembly.update', id: assembly, parentId: target || null });
  };

  const indent = (depth: number) => ({ paddingLeft: 10 + depth * 14 });

  return (
    <div className="panel" style={{ flex: 1 }} onDragOver={(e) => allow(e, ROOT)} onDragLeave={() => setDropOn(null)} onDrop={(e) => drop(e, ROOT)}>
      <div className={`panel-head ${dropOn === ROOT ? 'drop-target' : ''}`}>
        Robot
        <span className="count">
          {project.assemblies.length ? `${project.assemblies.length} sub-assemblies · ` : ''}
          {project.parts.length} parts
        </span>
        <button className="icon-btn sm" title={selection.length ? 'Group the selected parts into a new sub-assembly' : 'New sub-assembly'} onClick={() => void createAssembly()}>
          <FolderPlus size={13} />
        </button>
      </div>
      <div className="panel-body">
        {rows.map((row) => {
          if (row.kind === 'assembly') {
            const a = row.assembly;
            const Icon = row.open ? FolderOpen : Folder;
            return (
              <div
                key={a.id}
                className={`tree-item ${selectedAssembly === a.id ? 'selected' : ''} ${focus === a.id ? 'focused' : ''} ${dropOn === a.id ? 'drop-target' : ''}`}
                style={indent(row.depth)}
                draggable
                onDragStart={(e) => dragAssembly(e, a)}
                onDragOver={(e) => allow(e, a.id)}
                onDrop={(e) => drop(e, a.id)}
                onClick={() => selectAssembly(a.id)}
                onDoubleClick={() => setFocus(focus === a.id ? null : a.id)}
                title="Click to select · double-click to open"
              >
                <button
                  className="icon-btn sm twisty"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(a.id);
                  }}
                >
                  {row.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
                <Icon size={13} className="folder" />
                <span className="name asm">{a.name}</span>
                <span className="muted small">{row.partCount}</span>
                <span className="row-actions">
                  <button
                    className="icon-btn sm"
                    title={focus === a.id ? 'Back to the whole robot' : 'Open: show only this sub-assembly'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setFocus(focus === a.id ? null : a.id);
                    }}
                  >
                    <LogIn size={13} />
                  </button>
                </span>
              </div>
            );
          }
          if (row.kind === 'fasteners') {
            return (
              <div key={row.key} className="tree-item" style={indent(row.depth)} onClick={() => toggle(row.key)} title="Screws, nuts and standoffs of this level">
                <button className="icon-btn sm twisty">{row.open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</button>
                <span className="name">Screws and nuts</span>
                <span className="muted small">{row.ids.length}</span>
              </div>
            );
          }
          const part = row.part;
          // Every part carries the mark of its standard group; one whose group is hidden steps back like a hidden part.
          const group = groupOf(part, lookup(part.moduleId));
          const unseen = part.visible === false || groupView[group] === 'hidden' || !isInside(project, part, focus);
          return (
            <div
              key={part.id}
              ref={part.id === primary ? selectedRow : undefined}
              className={`tree-item ${selection.includes(part.id) ? 'selected' : ''} ${flash.includes(part.id) ? 'agent' : ''}`}
              style={{ paddingLeft: 32 + row.depth * 14, opacity: unseen ? 0.45 : 1 }}
              title={GROUP_INFO[group].label}
              draggable
              onDragStart={(e) => dragPart(e, part)}
              onClick={(e) => select([part.id], e.shiftKey || e.ctrlKey)}
            >
              <GroupIcon group={group} size={12} className="group-mark" />
              <span className="name">{part.name}</span>
              <span className="ref">{part.id}</span>
              {row.mated && <Link2 size={11} className="muted" aria-label="Mated onto another part" />}
              <span className="row-actions">
                <button
                  className="icon-btn sm"
                  title={part.visible === false ? 'Show' : 'Hide'}
                  onClick={(e) => {
                    e.stopPropagation();
                    void dispatch({ type: 'part.update', id: part.id, patch: { visible: part.visible === false } });
                  }}
                >
                  {part.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
                <button
                  className="icon-btn sm"
                  title="Delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    void dispatch({ type: 'part.remove', ids: [part.id] });
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </span>
            </div>
          );
        })}
        {!rows.length && <div className="bottom-empty">No parts yet. Use “Add part” below, or ask an agent to build the robot.</div>}
      </div>
    </div>
  );
}
