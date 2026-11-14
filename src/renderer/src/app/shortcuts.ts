import { useEffect } from 'react';
import { dispatch, redo, undo, useApp } from '@/state/store';
import { WORKSPACE_LIST } from './workspaces';

// The code editor does not always type into an <input>, so anything inside it counts as typing too.
const typing = (el: EventTarget | null): boolean => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable || !!el.closest('.monaco-editor'));

/** Keyboard shortcuts of the whole window. Views listen for the rs:* events they care about. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target as HTMLElement | null)) return;
      const s = useApp.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') {
        e.preventDefault();
        void (e.shiftKey ? redo() : undo());
      } else if (mod && key === 'y') {
        e.preventDefault();
        void redo();
      } else if (mod && key === 'd') {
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
        if (s.mcpDialog) s.setMcpDialog(false);
        else if (s.addingPart) s.setAddingPart(false);
        else if (s.drawer) s.setDrawer(null);
        else {
          s.select([]);
          s.selectNet(null);
          s.selectAssembly(null);
          s.setFocusModule(null);
        }
        window.dispatchEvent(new CustomEvent('rs:escape'));
      } else if (!mod && /^[1-9]$/.test(e.key)) {
        const place = WORKSPACE_LIST[Number(e.key) - 1];
        if (place) s.setWorkspace(place.id);
      } else if (!mod && s.workspace === 'assembly') {
        if (key === 'w' || key === 'g') s.setTransformMode('translate');
        else if (key === 'e' || key === 'r') s.setTransformMode('rotate');
        else if (key === 'f') window.dispatchEvent(new CustomEvent('rs:fit'));
        else if (key === 'p') s.togglePickMode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
