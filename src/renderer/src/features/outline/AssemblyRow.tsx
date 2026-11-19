import { ChevronDown, ChevronRight, Folder, FolderOpen, LogIn } from 'lucide-react';
import { memo } from 'react';
import type { Assembly } from '@core/types';
import { useApp } from '@/state/store';
import { openRobotMenu } from '@/features/robot/RobotMenu';
import type { TreeDrop } from './useTreeDrop';

interface AssemblyRowProps {
  assembly: Assembly;
  depth: number;
  partCount: number;
  open: boolean;
  /** A dragged row is over it. */
  over: boolean;
  drop: TreeDrop;
  /** The key its fold is kept under: `onToggle` is told it. */
  rowKey: string;
  onToggle(key: string): void;
}

/**
 * A sub-assembly inside a group: click selects it, double-click opens it (drills the
 * views into it), right-click opens its menu, and it can be dragged into another one or receive parts.
 */
export const AssemblyRow = memo(function AssemblyRow({ assembly, depth, partCount, open, over, drop, rowKey, onToggle }: AssemblyRowProps) {
  const selected = useApp((s) => s.selectedAssembly === assembly.id);
  const focused = useApp((s) => s.focusAssembly === assembly.id);
  const setFocus = (id: string | null) => useApp.getState().setFocusAssembly(id);
  const Icon = open ? FolderOpen : Folder;
  return (
    <div
      className={`tree-item ${selected ? 'selected' : ''} ${focused ? 'focused' : ''} ${over ? 'drop-target' : ''}`}
      style={{ paddingLeft: 10 + depth * 14 }}
      draggable
      onDragStart={(e) => drop.dragAssembly(e, assembly)}
      onDragOver={(e) => drop.allow(e, { assembly: assembly.id })}
      onDrop={(e) => drop.drop(e, { assembly: assembly.id })}
      onClick={() => useApp.getState().selectAssembly(assembly.id)}
      onDoubleClick={() => setFocus(focused ? null : assembly.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        openRobotMenu(e.clientX, e.clientY, { assembly: assembly.id });
      }}
      title="Click to select · double-click to open · right-click for more"
    >
      <button
        className="icon-btn sm twisty"
        onClick={(e) => {
          e.stopPropagation();
          onToggle(rowKey);
        }}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      <Icon size={13} className="folder" />
      <span className="name asm">{assembly.name}</span>
      <span className="muted small">{partCount || 'empty'}</span>
      <span className="row-actions">
        <button
          className="icon-btn sm"
          title={focused ? 'Back to the whole robot' : 'Open: show only this sub-assembly'}
          onClick={(e) => {
            e.stopPropagation();
            setFocus(focused ? null : assembly.id);
          }}
        >
          <LogIn size={13} />
        </button>
      </span>
    </div>
  );
});
