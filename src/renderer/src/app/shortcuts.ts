import { useEffect } from 'react';
import { isDesign } from '@core/windows';
import { client } from '@/state/api';
import { dispatch, redo, syncBoards, undo, useApp } from '@/state/store';
import { runRobotKey } from '@/features/robot/keys/robotKeys';
import { runEditorHistory } from '@/features/editor/profileHistory';
import { WORKSPACE_LIST } from './workspaces';

// The code editor does not always type into an <input>, so anything inside it counts as typing too.
const typing = (el: EventTarget | null): boolean => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable || !!el.closest('.monaco-editor'));

/** Ctrl+ keys and plain keys of a schematic sheet, as the events its sheet listens for. */
const SHEET_MOD_KEYS: Record<string, string> = { c: 'rs:schematic-copy', v: 'rs:schematic-paste', d: 'rs:schematic-duplicate', a: 'rs:schematic-select-all', f: 'rs:schematic-find' };
const SHEET_KEYS: Record<string, string> = { x: 'rs:schematic-mirror' };
const own = (keys: Record<string, string>, key: string): string | undefined => (Object.hasOwn(keys, key) ? keys[key] : undefined);

/** Keyboard shortcuts of the whole window. Views listen for the rs:* events they care about. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      // Schematic dialogs own their keyboard, including Escape in an input and Delete.
      if (document.querySelector('[role="dialog"][data-schematic-dialog], [role="dialog"][data-pcb-dialog]')) return;
      // A dialog is in front: Escape closes it, also from one of its fields, and no other key
      // reaches what is behind it (Delete would remove the selected parts).
      if (s.addDialog || s.mcpDialog || s.librariesDialog || s.toolpath) {
        if (e.key !== 'Escape') return;
        // The one in front first: Libraries opens over the Add dialog; a simulation over everything.
        if (s.toolpath) s.setToolpath(null);
        else if (s.librariesDialog) s.setLibrariesDialog(false);
        else if (s.mcpDialog) s.setMcpDialog(false);
        else s.setAddDialog(null);
        return;
      }
      // Settings (brief 180): Ctrl+, opens them from anywhere, as in JetBrains' IDEs and VS Code.
      if ((e.ctrlKey || e.metaKey) && e.key === ',' && !client.view) {
        e.preventDefault();
        s.openSettings(s.settingsPage ? null : undefined);
        return;
      }
      if (typing(e.target as HTMLElement | null)) return;
      // Settings stand in place of the place: Escape goes back, nothing else reaches what is behind them.
      if (s.settingsPage) {
        if (e.key === 'Escape') s.openSettings(null);
        return;
      }
      // On the Home page there is no place to act on: Escape goes back, a number goes to that place.
      if (s.home) {
        if (e.key === 'Escape') s.setHome(false);
        else if (!e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key) && WORKSPACE_LIST[Number(e.key) - 1]) s.setWorkspace(WORKSPACE_LIST[Number(e.key) - 1].id);
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (isDesign(client.view) && mod && !e.altKey && (key === 'z' || key === 'y')) {
        e.preventDefault();
        const action = key === 'y' || e.shiftKey ? 'redo' : 'undo';
        runEditorHistory(action, action === 'undo' ? undo : redo);
        return;
      }
      // The 3D view's own keys, SolidWorks' among them (brief 144), come first where the robot is shown in 3D.
      if (runRobotKey(e)) return;
      if (isDesign(client.view)) {
        if (key === 'escape' || mod && key === 's') {
          e.preventDefault();
          window.dispatchEvent(new Event(key === 's' ? 'rs:design-save' : 'rs:escape'));
          return;
        }
        if (mod && key === 'd') return;
      }
      // The schematic's editing keys (Altium's): the sheet that is shown acts on its own selection.
      // Highlighted text (in the Details panel, say) is copied as text, as anywhere.
      const textChosen = mod && key === 'c' && !!window.getSelection()?.toString();
      const sheetKey = s.workspace === 'schematic' && !e.altKey && !textChosen && (mod ? own(SHEET_MOD_KEYS, key) : !e.shiftKey ? own(SHEET_KEYS, key) : undefined);
      if (sheetKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent(sheetKey));
        return;
      }
      if (mod && key === 's' && s.workspace === 'pcb') {
        // Save in the PCB place: every change is saved already — what Save does is bring the board in the robot up to this PCB now (brief 181).
        e.preventDefault();
        void syncBoards().then(() => s.toast('info', 'Saved. The board in the robot is as this PCB is now.'));
      } else if (mod && key === 'z') {
        e.preventDefault();
        void (e.shiftKey ? redo() : undo());
      } else if (mod && key === 'y') {
        // Redo in every place (brief 191); in the Code editor Monaco redoes the file itself.
        e.preventDefault();
        void redo();
      } else if (mod && key === 'd' && s.workspace !== 'code') {
        // In Code, Ctrl+D and Ctrl+Y are JetBrains' (duplicate and delete a line) — never a part's.
        e.preventDefault();
        if (s.selection.length === 1) void dispatch({ type: 'part.duplicate', id: s.selection[0] });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        // Delete removes parts only where parts are what you are looking at.
        if (s.workspace === 'pcb') window.dispatchEvent(new CustomEvent('rs:pcb-delete'));
        else if (s.workspace === 'schematic') {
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
      } else if (!mod && key === 'd' && s.workspace === 'schematic') {
        // Details of what is selected (brief 129): asked for, never opened by a click.
        if (s.selection.length || s.selectedAssembly || s.selectedNet) s.setDetails(!s.details);
      } else if (!mod && key === 'r' && s.workspace === 'schematic') {
        // R turns the selected two-terminal symbols a quarter turn; Shift+R the other way (brief 138).
        if (s.selection.length) window.dispatchEvent(new CustomEvent('rs:schematic-turn', { detail: e.shiftKey ? -90 : 90 }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
