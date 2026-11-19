import { create } from 'zustand';
import type { AnnotationTarget } from '@core/annotations';
import type { Workspace } from '@core/types';

/**
 * This window's part of the notes for the agent (brief 204): whether a click writes a note, the note being written, the
 * full list, and a note waiting to be shown in a place that is not on screen yet. The notes themselves are the project's.
 */
export interface Composer {
  /** The note being edited; absent while a new one is written. */
  id?: string;
  place: Workspace;
  target: AnnotationTarget;
  text: string;
  voice?: boolean;
  /** Where it opens: beside the point clicked, or beside the queue. */
  at: { x: number; y: number } | 'tray';
}

interface AnnotateState {
  /** A click in the place writes a note on what it picks. */
  mode: boolean;
  composer: Composer | null;
  dialog: boolean;
  /** The queue opened from the button's chevron (brief 210): closed until it is asked for. */
  trayOpen: boolean;
  /** A note's target to show once its place is on screen; that place takes it. */
  pending: { place: Workspace; target: AnnotationTarget } | null;
  /** Where the queue stands on screen, as it last measured itself: a note edited from it opens beside it. */
  trayBox: { left: number; top: number; right: number; bottom: number } | null;
  /** How many of this window's places show the button in a bar of their own; with none, it floats in a corner. */
  hosts: number;
  /** A place shows the button in its own bar; the returned call says it no longer does. */
  host(): () => void;
  setMode(on: boolean): void;
  open(composer: Composer): void;
  close(): void;
  setText(text: string, voice?: boolean): void;
  setDialog(open: boolean): void;
  setTrayOpen(open: boolean): void;
  setPending(pending: { place: Workspace; target: AnnotationTarget } | null): void;
}

export const useAnnotate = create<AnnotateState>((set, get) => ({
  mode: false,
  composer: null,
  dialog: false,
  trayOpen: false,
  pending: null,
  trayBox: null,
  hosts: 0,
  host() {
    set({ hosts: get().hosts + 1 });
    return () => set({ hosts: Math.max(0, get().hosts - 1) });
  },
  setMode(on) {
    if (get().mode === on) return;
    // Leaving the mode puts away a note nobody started writing.
    set({ mode: on, ...(!on && get().composer && !get().composer!.text.trim() ? { composer: null } : {}) });
  },
  open(composer) { set({ composer }); },
  close() { set({ composer: null }); },
  setText(text, voice) {
    const composer = get().composer;
    if (composer) set({ composer: { ...composer, text, ...(voice ? { voice: true } : {}) } });
  },
  setDialog(open) { set({ dialog: open }); },
  setTrayOpen(open) { set({ trayOpen: open }); },
  setPending(pending) { set({ pending }); },
}));
