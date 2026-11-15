import { useEffect } from 'react';
import { client } from '@/state/api';
import { dispatch, redo, undo, useApp } from '@/state/store';
import { WORKSPACE_LIST } from './workspaces';

// The code editor does not always type into an <input>, so anything inside it counts as typing too.
const typing = (el: EventTarget | null): boolean => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable || !!el.closest('.monaco-editor'));

/** Keyboard shortcuts of the whole window. Views listen for the rs:* events they care about. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      // Schematic dialogs own their keyboard, including Escape in an input and Delete.
      if (document.querySelector('[role="dialog"][data-schematic-dialog], [role="dialog"][data-pcb-dialog]')) return;
      // A dialog is in front: Escape closes it, also from one of its fields, and no other key
      // reaches what is behind it (Delete would remove the selected parts).
      if (s.addDialog || s.mcpDialog) {
        if (e.key !== 'Escape') return;
        if (s.mcpDialog) s.setMcpDialog(false);
        else s.setAddDialog(null);
        return;
      }
      if (typing(e.target as HTMLElement | null)) return;
      // On the Home page there is no place to act on: Escape goes back, a number goes to that place.
      if (s.home) {
        if (e.key === 'Escape') s.setHome(false);
        else if (!e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key) && WORKSPACE_LIST[Number(e.key) - 1]) s.setWorkspace(WORKSPACE_LIST[Number(e.key) - 1].id);
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') {
        e.preventDefault();
        void (e.shiftKey ? redo() : undo());
      } else if (mod && key === 'y' && s.workspace !== 'code') {
        e.preventDefault();
        void redo();
      } else if (mod && key === 'd' && s.workspace !== 'code') {
        // In Code, Ctrl+D and Ctrl+Y are JetBrains' (duplicate and delete a line) — never a part's.
        e.preventDefault();
        if (s.selection.length === 1) void dispatch({ type: 'part.duplicate', id: s.selection[0] });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        // Delete removes parts only where parts are what you are looking at.
        if (s.workspace === 'pcb') window.dispatchEvent(new CustomEvent('rs:pcb-delete'));
        else if (s.workspace === 'assembly' || s.workspace === 'schematic') {
          if (s.selection.length) void dispatch({ type: 'part.remove', ids: s.selection });
          else if (s.selectedNet) void dispatch({ type: 'net.remove', net: s.selectedNet });
        }
      } else if (e.key === 'Escape') {
        // Escape closes the innermost thing that is open, then clears the selection.
        if (s.drawer) s.setDrawer(null);
        else if (s.details) s.setDetails(false);
        else {
          s.select([]);
          s.selectNet(null);
          s.selectAssembly(null);
        }
        window.dispatchEvent(new CustomEvent('rs:escape'));
      } else if (!mod && /^[1-9]$/.test(e.key)) {
        // The number keys walk the top bar: a window of its own has none, and stays where it is.
        const place = client.view ? undefined : WORKSPACE_LIST[Number(e.key) - 1];
        if (place) s.setWorkspace(place.id);
      } else if (!mod && key === 'd' && (s.workspace === 'assembly' || s.workspace === 'motion' || s.workspace === 'schematic')) {
        // Details of what is selected (brief 129): asked for, never opened by a click.
        if (s.selection.length || s.selectedAssembly || s.selectedNet) s.setDetails(!s.details);
      } else if (!mod && key === 'r' && s.workspace === 'schematic') {
        // R turns the selected two-terminal symbols a quarter turn; Shift+R the other way (brief 138).
        if (s.selection.length) window.dispatchEvent(new CustomEvent('rs:schematic-turn', { detail: e.shiftKey ? -90 : 90 }));
      } else if (!mod && s.workspace === 'assembly') {
        if (key === 'w' || key === 'g') s.setTransformMode('translate');
        else if (key === 'e' || key === 'r') s.setTransformMode('rotate');
        else if (key === 'f') window.dispatchEvent(new CustomEvent('rs:fit'));
        else if (key === 'p') s.togglePickMode();
        else if (key === 'a') s.setAddDialog('part');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
