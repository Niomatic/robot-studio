import { useEffect, useRef } from 'react';
import type { AnnotationTarget } from '@core/annotations';
import { boardById } from '@core/boards';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import type { Pcb, Project, Workspace } from '@core/types';
import { useCode } from '@/features/code/ide/codeStore';
import { useApp } from '@/state/store';
import { useAnnotate } from './annotateStore';

/**
 * What a note is about (brief 204): what the place picked with the click that opened it. Most places say it through the shared
 * selection; a place that keeps its own (the PCB's tracks, the Project place's file, the motion shown) says it here.
 */
export interface PlaceHandlers {
  /** What is picked in this place now, or null to leave it to the shared selection. */
  source?(): AnnotationTarget | null;
  /** Shows a note's target that only this place knows how to pick again. */
  reveal?(target: AnnotationTarget): void;
}

const places = new Map<Workspace, { current: PlaceHandlers }>();

/** A place says what it has picked, and how to pick a note's target again, for as long as it is on screen. */
export function useAnnotatePlace(place: Workspace, handlers: PlaceHandlers): void {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    places.set(place, ref);
    // A note clicked elsewhere waits for its place: shown as soon as the place is here.
    const take = () => {
      const pending = useAnnotate.getState().pending;
      if (pending && pending.place === place && ref.current.reveal) { useAnnotate.getState().setPending(null); ref.current.reveal(pending.target); }
    };
    take();
    const unsubscribe = useAnnotate.subscribe((state, before) => { if (state.pending && state.pending !== before.pending) queueMicrotask(take); });
    return () => { unsubscribe(); if (places.get(place) === ref) places.delete(place); };
  }, [place]);
}

export const handlersOf = (place: Workspace): PlaceHandlers | undefined => places.get(place === 'controls' ? 'assembly' : place)?.current;

const PLACE_LABELS: Record<Workspace, string> = { assembly: 'The robot', controls: 'The robot', motion: 'Motion', schematic: 'The schematic', pcb: 'The PCB', code: 'The code', ai: 'The AI models', mechanical: 'Parts', project: 'The project', build: 'Building the robot' };

const partLabel = (project: Project, ids: string[]): string => {
  const named = ids.map((id) => project.parts.find((part) => part.id === id)).filter((part): part is Project['parts'][number] => !!part);
  if (named.length === 1) return `${named[0].id} · ${named[0].name}`;
  const shown = named.slice(0, 3).map((part) => part.id).join(', ');
  return `${named.length} parts: ${shown}${named.length > 3 ? ' …' : ''}`;
};

/** A schematic page, or the section shown, in words. */
function sheetTarget(project: Project, boardId: string | null, sheetId: string | null): AnnotationTarget | null {
  if (!boardId) return null;
  const board = boardById(project, boardId);
  const sheets = boardSheets(project, boardId);
  const sheet = sheets.find((item) => item.id === sheetId) ?? (sheets.length === 1 ? sheets[0] : undefined);
  return sheet
    ? { kind: 'sheet', label: `Page "${sheet.name}" of ${board.name}`, boardId, sheetId: sheet.id }
    : { kind: 'sheet', label: `The pages of ${board.name}`, boardId };
}

/** What the place picked, from the shared selection. */
function shared(place: Workspace): AnnotationTarget | null {
  const s = useApp.getState(), project = s.project;
  if (!project) return null;
  const ids = s.selection.filter((id) => project.parts.some((part) => part.id === id));
  if (place === 'schematic') {
    if (ids.length) {
      const page = schematicSheetOfPart(project, ids[0]);
      return { kind: 'part', ids, label: partLabel(project, ids), ...(page ? { boardId: page.boardId, sheetId: page.sheetId } : {}) };
    }
    const net = s.selectedNet ? project.nets.find((item) => item.id === s.selectedNet) : undefined;
    if (net) return { kind: 'net', ids: [net.id], label: `Connection ${net.name}`, ...(s.boardId ? { boardId: s.boardId } : {}), ...(s.schematicSheetId ? { sheetId: s.schematicSheetId } : {}) };
    return s.schematicSection === 'boards' ? sheetTarget(project, s.boardId, s.schematicSheetId) : null;
  }
  if (place === 'pcb') {
    const boardId = s.boardId ?? boardById(project).id;
    if (ids.length) return { kind: 'part', ids, label: partLabel(project, ids), boardId };
    return { kind: 'board', label: `Board ${boardById(project, boardId).name}`, boardId };
  }
  if (place === 'code') {
    const { active, caret } = useCode.getState();
    if (active) return { kind: 'code', label: `${active.partId} · ${active.path}, line ${caret.line}`, partId: active.partId, path: active.path, line: caret.line };
    return null;
  }
  if (ids.length) return { kind: 'part', ids, label: partLabel(project, ids) };
  const assemblyId = s.selectedAssembly ?? s.focusAssembly;
  const assembly = assemblyId ? project.assemblies.find((item) => item.id === assemblyId) : undefined;
  if (assembly) return { kind: 'assembly', ids: [assembly.id], label: `Sub-assembly ${assembly.name}` };
  return null;
}

/** Tracks and vias of a board picked on the PCB, as a note's target. */
export function copperTarget(pcb: Pcb, boardId: string, ids: string[], nets: Project['nets']): AnnotationTarget | null {
  const items = ids.map((id) => pcb.traces.find((trace) => trace.id === id) ?? pcb.vias.find((via) => via.id === id)).filter((item) => !!item);
  if (!items.length) return null;
  const net = (id: string) => nets.find((item) => item.id === id)?.name ?? id;
  const first = items[0];
  const label = items.length > 1 ? `${items.length} tracks and vias on ${[...new Set(items.map((item) => net(item.netId)))].slice(0, 3).join(', ')}` : 'layer' in first ? `Track on ${net(first.netId)}, ${first.layer}` : `Via on ${net(first.netId)}`;
  return { kind: 'copper', ids: items.map((item) => item.id), label, boardId };
}

/** What a note written now in this place is about: what the place picked, else the place itself. */
export function targetNow(place: Workspace): AnnotationTarget {
  return handlersOf(place)?.source?.() ?? shared(place) ?? { kind: 'place', label: PLACE_LABELS[place] ?? 'This place' };
}

/** Two targets are the same thing. */
export const sameTarget = (a: AnnotationTarget, b: AnnotationTarget): boolean => a.kind === b.kind && a.label === b.label && (a.ids ?? []).join() === (b.ids ?? []).join();
