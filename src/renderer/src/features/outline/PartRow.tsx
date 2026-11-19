import { CircuitBoard, Eye, EyeOff, Link2, Trash2 } from 'lucide-react';
import { memo, type Ref } from 'react';
import { boardOfRobotPart } from '@core/boardModule';
import type { SchematicAvatarIcon } from '@core/schematicAppearance';
import type { PartInstance } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { openRobotMenu } from '@/features/robot/RobotMenu';
import { PartKindIcon } from '@/ui/PartKindIcon';
import type { TreeDrop } from './useTreeDrop';

interface PartRowProps {
  part: PartInstance;
  depth: number;
  /** Mounted onto another part. */
  mated: boolean;
  /** A circuit board of the project, as its PCB makes it (brief 181). */
  board?: boolean;
  /** What the board carries: one component with it (brief 189), so its row stands for them too. */
  carries?: readonly string[];
  /** The kind of hardware an electrical part is, shown by its icon (brief 193), in `tone` — its group's colour — or its own. */
  hardware?: SchematicAvatarIcon;
  tone?: string;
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
 * A circuit board is one row for itself and what it carries (brief 189): a double-click opens it in the PCB place.
 */
export const PartRow = memo(function PartRow({ part, depth, mated, board, carries, hardware, tone, flashing, unseen, drop, rowRef }: PartRowProps) {
  const selected = useApp((s) => s.selection.includes(part.id) || (!!carries?.length && s.selection.some((id) => carries.includes(id))));
  const hidden = part.visible === false;
  const on = carries?.length ?? 0;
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
        const pcb = board && s.project && boardOfRobotPart(s.project, part);
        if (pcb) return s.openPcb(pcb);
        s.select([part.id]);
        s.setDetails(true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        openRobotMenu(e.clientX, e.clientY, { part: part.id });
      }}
    >
      {board && <CircuitBoard size={13} className="board-icon" aria-label="A circuit board, made from its PCB" />}
      {hardware && <PartKindIcon kind={hardware} size={13} color={part.schematicAppearance?.color ?? tone} />}
      <span className="name" title={board ? `${part.name} — a circuit board made from its PCB${on ? `, with the ${on} ${on === 1 ? 'component' : 'components'} placed on it` : ''}. Double-click opens it in the PCB place.` : undefined}>{part.name}</span>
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
          title={board ? 'Take it out of the robot (its PCB stays)' : 'Delete'}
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
