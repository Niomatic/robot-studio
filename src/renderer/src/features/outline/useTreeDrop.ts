import { useState, type DragEvent } from 'react';
import type { Assembly, PartGroup, PartInstance } from '@core/types';
import { dispatch, useApp } from '@/state/store';

const PART = 'application/x-rs-parts';
const ASSEMBLY = 'application/x-rs-assembly';

/**
 * Where a dragged row may be let go: on a sub-assembly (`assembly: ''` is the robot
 * itself) to put it there, or — parts only — on a group to make them part of that group.
 */
export type DropTarget = { assembly: string } | { group: PartGroup };

const idOf = (target: DropTarget): string => ('group' in target ? `group:${target.group}` : `assembly:${target.assembly}`);

/** Drag and drop in the outline: parts into sub-assemblies and groups, sub-assemblies into each other. */
export function useTreeDrop() {
  const [over, setOver] = useState<string | null>(null);
  return {
    isOver: (target: DropTarget): boolean => over === idOf(target),
    leave: (): void => setOver(null),
    dragPart(e: DragEvent, part: PartInstance): void {
      const { selection } = useApp.getState();
      // Dragging one of several selected parts takes them all.
      e.dataTransfer.setData(PART, JSON.stringify(selection.includes(part.id) ? selection : [part.id]));
      e.dataTransfer.effectAllowed = 'move';
    },
    dragAssembly(e: DragEvent, assembly: Assembly): void {
      e.dataTransfer.setData(ASSEMBLY, assembly.id);
      e.dataTransfer.effectAllowed = 'move';
    },
    allow(e: DragEvent, target: DropTarget): void {
      const types = e.dataTransfer.types;
      e.stopPropagation();
      // A sub-assembly has no group of its own, so it cannot be dropped on one.
      if (!types.includes(PART) && !(types.includes(ASSEMBLY) && 'assembly' in target)) return;
      e.preventDefault();
      setOver(idOf(target));
    },
    drop(e: DragEvent, target: DropTarget): void {
      e.preventDefault();
      e.stopPropagation();
      setOver(null);
      const parts = e.dataTransfer.getData(PART);
      const assembly = e.dataTransfer.getData(ASSEMBLY);
      if ('group' in target) {
        if (parts) void dispatch({ type: 'part.group', ids: JSON.parse(parts) as string[], group: target.group });
      } else if (parts) void dispatch({ type: 'assembly.assign', partIds: JSON.parse(parts) as string[], assemblyId: target.assembly || null });
      else if (assembly && assembly !== target.assembly) void dispatch({ type: 'assembly.update', id: assembly, parentId: target.assembly || null });
    },
  };
}

export type TreeDrop = ReturnType<typeof useTreeDrop>;
