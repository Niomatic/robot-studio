import { AppWindow, Bot, Box, CircuitBoard, Folder } from 'lucide-react';
import { childAssemblies, hierarchyOf, type HierarchyLevel } from '@core/assembly';
import { viewKey, type WindowView } from '@core/windows';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { editorOf, pcbOf } from '@/features/robot/menuItems';

const ICON = 13;

/** One level: what it is, and — where it can be edited by itself — the button that opens it in a window of its own. */
function Level({ depth, icon, name, id, here, view, pcb, onPick }: { depth: number; icon: React.ReactNode; name: string; id?: string; here?: boolean; view: WindowView | null; pcb?: string; onPick?(): void }) {
  const openWindow = useApp((s) => s.openWindow);
  const openPcb = useApp((s) => s.openPcb);
  // The window that already edits this level does not offer to open it again.
  const open = !!view && !!client.view && viewKey(view) === viewKey(client.view);
  return (
    <div className={`dt-level ${here ? 'here' : ''}`} style={{ paddingLeft: depth * 14 }}>
      <button className="what" disabled={!onPick} onClick={onPick} title={onPick ? 'Show its details' : undefined}>
        {icon}
        <span className="name">{name}</span>
        {id && <span className="ref">{id}</span>}
      </button>
      {view && !open && (
        <button className={`edit ${here ? 'primary' : ''}`} title={`Edit ${name} by itself, in a window of its own`} onClick={() => openWindow(view)}>
          <AppWindow size={12} /> Edit
        </button>
      )}
      {open && <span className="edit open">Open here</span>}
      {pcb && (
        <button className={`edit ${here ? 'primary' : ''}`} title={`${name} is made from its PCB: edit it in the PCB place`} onClick={() => openPcb(pcb)}>
          <CircuitBoard size={12} /> Edit in PCB
        </button>
      )}
    </div>
  );
}

/**
 * The hierarchy a thing sits in, at the top of its details (brief 175): the robot, every sub-assembly it is
 * inside, and itself — one close line each. Each level that can be edited by itself has its "Edit": the
 * sub-assembly or the part opens in a window of its own. A sub-assembly also lists the sub-assemblies right
 * under it. A click on a level's name shows that level's details — where a panel follows the selection: `pinned`, in the
 * window that edits a part by itself, the names are only names.
 */
export function Hierarchy({ of, pinned = false }: { of: { part: string } | { assembly: string }; pinned?: boolean }) {
  const project = useApp((s) => s.project)!;
  const selectAssembly = useApp((s) => s.selectAssembly);
  const select = useApp((s) => s.select);
  const setFocus = useApp((s) => s.setFocusAssembly);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const levels = hierarchyOf(project, of);
  if (levels.length < 2) return null;
  const last = levels.length - 1;
  const iconOf = (level: HierarchyLevel) => (level.kind === 'robot' ? <Bot size={ICON} /> : level.kind === 'assembly' ? <Folder size={ICON} /> : pcbOf(level) ? <CircuitBoard size={ICON} /> : <Box size={ICON} />);
  const pick = (level: HierarchyLevel, depth: number) => {
    if (depth === last) return undefined;
    // The robot: the whole of it, in the main window. A sub-assembly: selected, so this panel tells about it.
    if (level.kind === 'robot') return () => (client.view ? setWorkspace('assembly') : setFocus(null));
    if (pinned) return undefined;
    return level.kind === 'assembly' ? () => selectAssembly(level.id) : () => select([level.id]);
  };
  const inside = 'assembly' in of ? childAssemblies(project, of.assembly) : [];
  return (
    <nav className="dt-tree" aria-label="Where it sits in the robot">
      {levels.map((level, depth) => (
        <Level key={depth} depth={depth} icon={iconOf(level)} name={level.name} id={level.kind === 'robot' ? undefined : level.id} here={depth === last} view={editorOf(level)} pcb={pcbOf(level)} onPick={pick(level, depth)} />
      ))}
      {inside.map((child) => (
        <Level key={child.id} depth={levels.length} icon={<Folder size={ICON} />} name={child.name} id={child.id} view={{ assembly: child.id }} onPick={() => selectAssembly(child.id)} />
      ))}
    </nav>
  );
}
