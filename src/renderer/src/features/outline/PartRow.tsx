import { CircuitBoard, Eye, EyeOff, Link2, Trash2 } from 'lucide-react';
import { memo, type Ref } from 'react';
import type { PartInstance } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { openRobotMenu } from '@/features/robot/RobotMenu';
import type { TreeDrop } from './useTreeDrop';

interface PartRowProps {
  part: PartInstance;
  depth: number;
  /** Mounted onto another part. */
  mated: boolean;
  /** A circuit board of the project, as its PCB makes it (brief 181). */
  board?: boolean;
  /** Just changed by an agent. */
  flashing: boolean;
  /** Not drawn in the 3D view right now: hidden itself, in a hidden group, or outside the opened sub-assembly. */
  unseen: boolean;
  drop: TreeDrop;
  rowRef?: Ref<HTMLDivElement>;
}

/**
 * A part in the outline: click selects it, double-click shows its details, right-click opens its menu, drag puts it
 * into another sub-assembly or group. It is drawn again only when something of its own changes (brief 175): whether
 * it is selected it asks the store itself, so a click draws two rows, not the list.
 */
export const PartRow = memo(function PartRow({ part, depth, mated, board, flashing, unseen, drop, rowRef }: PartRowProps) {
  const selected = useApp((s) => s.selection.includes(part.id));
  const hidden = part.visible === false;
  return (
    <div
      ref={rowRef}
      className={`tree-item ${selected ? 'selected' : ''} ${flashing ? 'agent' : ''}`}
      style={{ paddingLeft: 32 + depth * 14, opacity: unseen ? 0.45 : 1 }}
      draggable
      onDragStart={(e) => drop.dragPart(e, part)}
      onClick={(e) => useApp.getState().select([part.id], e.shiftKey || e.ctrlKey)}
      onDoubleClick={() => {
        // Only where the Details panel is: control mode has the outline but not the panel.
        const s = useApp.getState();
        if (s.workspace !== 'assembly') return;
        s.select([part.id]);
        s.setDetails(true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        openRobotMenu(e.clientX, e.clientY, { part: part.id });
      }}
    >
      {board && <CircuitBoard size={12} style={{ color: 'var(--group-electronics)', flex: 'none' }} aria-label="A circuit board, made from its PCB" />}
      <span className="name">{part.name}</span>
      <span className="ref">{part.id}</span>
      {mated && <Link2 size={11} className="muted" aria-label="Mated onto another part" />}
      <span className="row-actions">
        <button
          className="icon-btn sm"
          title={hidden ? 'Show' : 'Hide'}
          onClick={(e) => {
            e.stopPropagation();
            void dispatch({ type: 'part.update', id: part.id, patch: { visible: hidden } });
          }}
        >
          {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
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
});
