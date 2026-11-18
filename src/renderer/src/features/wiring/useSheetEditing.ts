import { useEffect, useRef } from 'react';
import { SCH, canMirror, canTurn, symbolLayout, symbolMirror, symbolTurn } from '@core/schematic';
import { pinTouches } from '@core/schematicConnect';
import type { SchematicScope } from '@core/schematicScope';
import type { PinRef, Project, Vec2 } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { copiedSymbols, copySymbols } from '@/features/wiring/sheetClipboard';
import type { NetView, Sym } from '@/features/wiring/wiringModel';

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

interface Editing {
  project: Project;
  symbols: Sym[];
  nets: NetView[];
  target: SchematicScope;
  editable: boolean;
  /** Where the pointer last was on the sheet, if it is over it: where a paste lands. */
  pointer(): Vec2 | null;
}

/**
 * What a person does to the symbols of a sheet besides dragging them (Altium's editing keys): turn (R), mirror (X), copy
 * (Ctrl+C), paste at the pointer (Ctrl+V), duplicate (Ctrl+D), select all (Ctrl+A); flag a pin not connected; draw a net
 * with labels. Each acts on the selection when the symbol it is asked for is part of it. The window's keys reach it as rs:* events.
 */
export function useSheetEditing(edit: Editing) {
  const select = useApp((s) => s.select);
  const toast = useApp((s) => s.toast);
  const onSheet = (ids: string[]) => ids.filter((id) => edit.symbols.some((sym) => sym.part.id === id));
  /** The symbols an action asked for one of acts on: the whole selection when it is in it. */
  const chosen = (id?: string) => {
    const selection = onSheet(useApp.getState().selection);
    return id === undefined ? selection : selection.includes(id) ? selection : onSheet([id]);
  };
  const place = (sym: Sym, turn: number, mirror: boolean) => {
    const moved = { ...sym, layout: symbolLayout(sym.def, undefined, !!sym.picture, turn as 0 | 90 | 180 | 270, mirror) };
    return pinTouches(moved, edit.symbols, edit.nets).map((touch): PinRef[] => [touch.pin, touch.to]);
  };

  const actions = {
    /** A quarter turn of each two-terminal symbol, where it stands (brief 138); a pin that comes to rest on a pin or a wire joins it. */
    turn(by: number, id?: string) {
      if (!edit.editable) return;
      for (const sym of edit.symbols.filter((item) => chosen(id).includes(item.part.id) && canTurn(item.def))) {
        const rotation = (symbolTurn(sym.part) + by + 360) % 360;
        void dispatch({ type: 'schematic.move', id: sym.part.id, x: sym.x, y: sym.y, rotation, connect: place(sym, rotation, symbolMirror(sym.part)) });
      }
    },
    /** Flips each symbol left for right where it stands (Altium's X): its pins face the other way. */
    mirror(id?: string) {
      if (!edit.editable) return;
      const syms = edit.symbols.filter((item) => chosen(id).includes(item.part.id));
      const mirrorable = syms.filter((sym) => canMirror(sym.def));
      if (syms.length && !mirrorable.length) toast('info', 'A motor or a battery keeps its drawing: it cannot be mirrored.');
      for (const sym of mirrorable) {
        const mirror = !symbolMirror(sym.part);
        void dispatch({ type: 'schematic.move', id: sym.part.id, x: sym.x, y: sym.y, mirror, connect: place(sym, symbolTurn(sym.part), mirror) });
      }
    },
    copy(id?: string) {
      const ids = chosen(id);
      if (!ids.length) return toast('info', 'Nothing to copy: select symbols first.');
      copySymbols(edit.project.id, ids);
      toast('info', `Copied ${ids.length === 1 ? ids[0] : `${ids.length} symbols`} — Ctrl+V pastes ${ids.length === 1 ? 'it' : 'them'} at the pointer, with the connections among them.`);
    },
    /** Copies of what was copied, at the pointer, on this page — another board's too. */
    paste() {
      if (!edit.editable) return toast('info', 'This view is read-only: paste on a board\'s sheet.');
      const ids = copiedSymbols(edit.project.id, (id) => edit.project.parts.some((part) => part.id === id));
      if (!ids) return toast('info', 'Nothing to paste: select symbols and press Ctrl+C first.');
      if (!ids.length) return toast('info', 'The symbols that were copied are gone.');
      const at = edit.pointer();
      const target = edit.target as Extract<SchematicScope, { kind: 'board' }>;
      void dispatch<{ ids: string[] }>({ type: 'schematic.copy', ids, boardId: target.boardId, sheetId: target.sheetId, ...(at ? { at: { x: snap(at[0]), y: snap(at[1]) } } : {}) })
        .then((result) => result && select(result.ids));
    },
    /** Copies beside the originals, where they cover and touch nothing. */
    duplicate(id?: string) {
      if (!edit.editable) return;
      const ids = chosen(id);
      if (!ids.length) return toast('info', 'Nothing to duplicate: select symbols first.');
      void dispatch<{ ids: string[] }>({ type: 'schematic.copy', ids }).then((result) => result && select(result.ids));
    },
    selectAll() { select(edit.symbols.map((sym) => sym.part.id)); },
    /** The symbols an action asked of one of them acts on: the selection when it holds it, else that one. */
    chosen,
    noConnect(pin: PinRef, on: boolean) { void dispatch({ type: 'schematic.noConnect', pins: [pin], on }); },
    labels(net: string, labels: boolean) { void dispatch({ type: 'schematic.labels', net, labels }); },
    canPaste: () => !!copiedSymbols(edit.project.id, (id) => edit.project.parts.some((part) => part.id === id))?.length,
  };

  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    const on: Record<string, (event: Event) => void> = {
      'rs:schematic-turn': (event) => latest.current.turn((event as CustomEvent<number>).detail),
      'rs:schematic-mirror': () => latest.current.mirror(),
      'rs:schematic-copy': () => latest.current.copy(),
      'rs:schematic-paste': () => latest.current.paste(),
      'rs:schematic-duplicate': () => latest.current.duplicate(),
      'rs:schematic-select-all': () => latest.current.selectAll(),
    };
    for (const [name, run] of Object.entries(on)) window.addEventListener(name, run);
    return () => { for (const [name, run] of Object.entries(on)) window.removeEventListener(name, run); };
  }, []);
  return actions;
}
