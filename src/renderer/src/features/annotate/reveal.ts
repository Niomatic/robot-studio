import type { Annotation } from '@core/annotations';
import { useApp } from '@/state/store';
import { useAnnotate } from './annotateStore';
import { handlersOf } from './targets';

/**
 * Goes back to what a note is about (brief 204): the place it was written in, with its target picked as it was — a part
 * selected (on its page, its board or in the robot), a connection, a page, a line of code. What only one place knows how to
 * pick (a track, a file, a motion) is handed to it as soon as it is on screen.
 */
export function revealNote(note: Annotation): void {
  const s = useApp.getState(), project = s.project, target = note.target;
  const place = note.place === 'controls' ? 'assembly' : note.place;
  if (!project) return;
  const ids = (target.ids ?? []).filter((id) => target.kind !== 'part' || project.parts.some((part) => part.id === id));
  if (target.kind === 'part' && target.ids?.length && !ids.length) s.toast('info', `${target.ids.join(', ')} is no longer in the project.`);
  switch (target.kind) {
    case 'part':
      if (!ids.length) return void s.setWorkspace(place);
      if (place === 'schematic') s.revealOnSchematic(ids[0]);
      else if (place === 'pcb') s.revealOnPcb(ids[0]);
      else if (place === 'assembly') s.revealInRobot(ids[0]);
      else s.setWorkspace(place);
      if (ids.length > 1 || (place !== 'schematic' && place !== 'pcb' && place !== 'assembly')) s.select(ids);
      return;
    case 'assembly':
      s.setWorkspace(place);
      if (ids[0] && project.assemblies.some((item) => item.id === ids[0])) s.selectAssembly(ids[0]);
      return;
    case 'net':
    case 'sheet':
      if (target.boardId) s.setSchematicView({ section: 'boards', boardId: target.boardId, sheetId: target.sheetId ?? null, assemblyId: null, list: null });
      s.setWorkspace('schematic');
      if (target.kind === 'net' && ids[0] && project.nets.some((net) => net.id === ids[0])) s.selectNet(ids[0]);
      return;
    case 'board':
      if (target.boardId) s.openPcb(target.boardId); else s.setWorkspace('pcb');
      return;
    case 'code':
      if (target.partId && target.path) s.openCode({ partId: target.partId, path: target.path, line: target.line ?? 1 });
      else s.setWorkspace('code');
      return;
    case 'copper':
      if (target.boardId) s.openPcb(target.boardId); else s.setWorkspace('pcb');
      break;
    default:
      s.setWorkspace(place);
  }
  // What only the place knows how to pick: at once when it is on screen, else as soon as it is.
  if (target.kind === 'place') return;
  s.setWorkspace(place);
  const handlers = handlersOf(place);
  if (handlers?.reveal && useApp.getState().workspace === place) handlers.reveal(target);
  else useAnnotate.getState().setPending({ place, target });
}
