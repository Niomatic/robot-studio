import { boardById, boardLayout, projectForBoard } from '../boards';
import { fabricationDrawing, isGeneratedDrawing } from '../pcbDrawing';
import { MAX_PCB_GRAPHICS, movePcbGraphic, normalizePcbGraphic, normalizePcbMask, pcbMask, type PcbGraphic, type PcbMaskSettings } from '../pcbGraphics';
import type { ModuleLookup, Project, Vec2 } from '../types';

export type PcbGraphicCommand = (
  /** Adds the graphic, or replaces the one of its id; `expected` null = it must be new. */
  | { type: 'pcb.graphic.set'; graphic: unknown; expected?: PcbGraphic | null }
  | { type: 'pcb.graphic.remove'; ids: string[] }
  | { type: 'pcb.graphic.move'; ids: string[]; delta: Vec2 }
  | { type: 'pcb.graphic.lock'; id: string; locked: boolean }
  /** Settings left out keep theirs; null puts KiCad's defaults back. */
  | { type: 'pcb.mask.set'; mask: Partial<PcbMaskSettings> | null }
  /** The board's outline dimensioned and its notes written on the fabrication drawing, from what the board says (brief 159). */
  | { type: 'pcb.drawing.generate' }
) & { projectId?: string; boardId?: string };

/** The silkscreen and the mask's openings (brief 155): guarded like copper, one Undo step each. */
export function applyPcbGraphicCommand(project: Project, command: PcbGraphicCommand, lookup: ModuleLookup = () => undefined): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the board graphic edit. Refresh the board.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId), graphics = pcb.graphics ?? [];
  const find = (id: string) => {
    const found = graphics.find((graphic) => graphic.id === id);
    if (!found) throw new Error(`Board graphic ${id} is not on board ${boardId}.`);
    return found;
  };
  const ids = (list: unknown) => {
    if (!Array.isArray(list) || !list.length || list.length > MAX_PCB_GRAPHICS || list.some((id) => typeof id !== 'string')) throw new Error('Name the board graphics by their ids.');
    return [...new Set(list as string[])];
  };
  const store = (next: PcbGraphic[]) => { if (next.length) pcb.graphics = next; else delete pcb.graphics; };
  switch (command.type) {
    case 'pcb.graphic.set': {
      const graphic = normalizePcbGraphic(command.graphic, pcb), current = graphics.find((item) => item.id === graphic.id);
      if (command.expected !== undefined && JSON.stringify(current ?? null) !== JSON.stringify(command.expected === null ? null : normalizePcbGraphic(command.expected))) throw new Error(`Board graphic ${graphic.id} changed since it was read. Refresh the selection.`);
      const unlocked = (item: PcbGraphic) => JSON.stringify({ ...item, locked: undefined });
      if (current?.locked && unlocked(graphic) !== unlocked(current)) throw new Error(`Board graphic ${graphic.id} is locked. Unlock it before editing.`);
      if (!current && graphics.length >= MAX_PCB_GRAPHICS) throw new Error(`A board holds at most ${MAX_PCB_GRAPHICS} graphics.`);
      store(current ? graphics.map((item) => item.id === graphic.id ? graphic : item) : [...graphics, graphic]);
      return { boardId, graphic, added: !current };
    }
    case 'pcb.graphic.remove': {
      const remove = new Set(ids(command.ids).map((id) => find(id)).map((graphic) => {
        if (graphic.locked) throw new Error(`Board graphic ${graphic.id} is locked. Unlock it before removing.`);
        return graphic.id;
      }));
      store(graphics.filter((graphic) => !remove.has(graphic.id)));
      return { boardId, removed: [...remove] };
    }
    case 'pcb.graphic.move': {
      const move = new Set(ids(command.ids));
      if (!Array.isArray(command.delta) || command.delta.length !== 2 || !command.delta.every(Number.isFinite)) throw new Error('A move needs [dx, dy] in mm.');
      for (const id of move) if (find(id).locked) throw new Error(`Board graphic ${id} is locked. Unlock it before moving.`);
      // Each moved graphic is checked again: one that would leave the board is refused, and nothing moves.
      store(graphics.map((graphic) => move.has(graphic.id) ? normalizePcbGraphic(movePcbGraphic(graphic, command.delta), pcb) : graphic));
      return { boardId, moved: [...move] };
    }
    case 'pcb.graphic.lock': {
      if (typeof command.locked !== 'boolean') throw new Error('A board graphic lock must be true or false.');
      find(command.id);
      store(graphics.map((graphic) => {
        if (graphic.id !== command.id) return graphic;
        const next = { ...graphic }; if (command.locked) next.locked = true; else delete next.locked;
        return next;
      }));
      return { boardId, id: command.id, locked: command.locked };
    }
    case 'pcb.drawing.generate': {
      // What it made before is made again; a person's own dimensions and notes, and generated ones they locked, stay.
      const kept = graphics.filter((graphic) => !isGeneratedDrawing(graphic.id) || graphic.locked), taken = new Set(kept.map((graphic) => graphic.id));
      const made = fabricationDrawing(projectForBoard(project, boardId), lookup).filter((graphic) => !taken.has(graphic.id));
      if (kept.length + made.length > MAX_PCB_GRAPHICS) throw new Error(`A board holds at most ${MAX_PCB_GRAPHICS} graphics.`);
      store([...kept, ...made]);
      return { boardId, made: made.map((graphic) => graphic.id) };
    }
    case 'pcb.mask.set': {
      if (command.mask === null) delete pcb.mask;
      else pcb.mask = normalizePcbMask({ ...pcbMask(pcb), ...command.mask });
      return { boardId, mask: pcbMask(pcb) };
    }
  }
}
