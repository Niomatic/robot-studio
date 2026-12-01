import { Bot, Box, CircuitBoard, DraftingCompass, FileCode, Folder, GitBranch, PanelTopClose, Redo2, Undo2 } from 'lucide-react';
import { useEffect } from 'react';
import { isDesign, isEditor, type WindowView } from '@core/windows';
import { workspaceInfo } from '@/app/workspaces';
import '@/features/windows/windows.css';
import { scopeName } from '@core/history';
import { redo, request, undo, useApp, useHistory } from '@/state/store';
import { canRedoProfile, canUndoProfile, runEditorHistory, useSketchHistory } from '@/features/editor/profileHistory';
import { useWizardHistory } from '@/features/editor/wizard/wizardHistory';
import { finishEdits, partEdits, previewEdits } from '@/features/editor/draftHistory';
import { AgentPill, HealthPill } from './Pills';

/**
 * The bar of a window of its own (brief 115): what it shows and of which project, the
 * same pills as the main window, and the way back into it. It has no places: the main
 * window keeps the map of the studio. A window that edits a sub-assembly or a part by itself
 * (brief 175) is named after that thing.
 */
export function WindowBar({ view }: { view: WindowView }) {
  const project = useApp((s) => s.project!.name);
  // This place's own Undo and Redo (brief 191).
  const history = useHistory();
  const preview = previewEdits.useHistory();
  const sketchOpen = useSketchHistory((s) => !!s.session);
  const sketch = sketchOpen && !preview.current;
  const canUndoSketch = useSketchHistory(canUndoProfile);
  const canRedoSketch = useSketchHistory(canRedoProfile);
  const wizard = useWizardHistory((s) => s.current?.value.op);
  const canUndoWizard = useWizardHistory((s) => s.past.length > 0);
  const canRedoWizard = useWizardHistory((s) => s.future.length > 0);
  const finish = finishEdits.useHistory();
  const part = partEdits.useHistory();
  const draftStack = preview.current ? preview : finish.current ? finish : part.current || part.future.length ? part : null;
  const localName = preview.current ? 'Feature preview' : finish.current?.op === 'fillet' ? 'Fillet' : finish.current ? 'Chamfer' : 'Part design';
  const historyName = sketch ? 'Sketch' : wizard === 'hole' ? 'Hole Wizard' : wizard ? 'External thread' : draftStack ? localName : scopeName(history.scope);
  const canUndo = !part.blocked && (sketch ? canUndoSketch : wizard ? canUndoWizard : draftStack ? draftStack.past.length > 0 : history.canUndo);
  const canRedo = !part.blocked && (sketch ? canRedoSketch : wizard ? canRedoWizard : draftStack ? draftStack.future.length > 0 : history.canRedo);
  // What is edited here, by its name in the project as it is now.
  const moduleId = 'design' in view ? view.design : 'drawing' in view ? view.drawing : undefined;
  const edited = useApp((s) => ('assembly' in view ? s.project!.assemblies.find((a) => a.id === view.assembly)?.name : 'part' in view ? s.project!.parts.find((p) => p.id === view.part)?.name : 'board' in view ? s.project!.boards?.find((b) => b.id === view.board)?.name : s.project!.customModules.find((m) => m.id === moduleId)?.name));
  const place = 'place' in view ? workspaceInfo(view.place) : null;
  const Icon = place?.icon ?? ('sourceControl' in view ? GitBranch : 'assembly' in view ? Folder : 'part' in view || isDesign(view) ? Box : 'drawing' in view ? DraftingCompass : 'board' in view ? CircuitBoard : FileCode);
  const name = place ? place.label : 'file' in view ? view.file.path : 'sourceControl' in view ? 'Source Control' : (edited ?? ('assembly' in view ? 'Sub-assembly' : 'board' in view ? 'Circuit board' : isDesign(view) ? 'Part design' : 'Part'));
  const badge = 'file' in view ? view.file.partId : 'assembly' in view ? view.assembly : 'part' in view ? view.part : isDesign(view) ? '3D Design' : 'drawing' in view ? 'Drawing' : 'board' in view ? 'Making' : 'sourceControl' in view ? 'Git' : null;

  // The taskbar and Alt+Tab tell the windows apart by this.
  useEffect(() => {
    document.title = `${name} · ${project} — Robot Studio`;
  }, [name, project]);

  return (
    <header className="topbar window-bar">
      <div className="brand">
        <span className="brand-mark">
          <Bot size={15} strokeWidth={2.4} />
        </span>
        <span className={`window-title ${'file' in view ? 'file' : ''}`} title={place?.formal ?? (isEditor(view) ? 'Edited by itself: what changes here changes in the robot' : undefined)}>
          <Icon size={15} />
          <span className="name">{name}</span>
        </span>
        {badge && <span className="badge accent">{badge}</span>}
        <span className="brand-slash">/</span>
        <span className="window-project">{project}</span>
      </div>
      <div className="status">
        <HealthPill />
        <AgentPill />
        <span className="sep" />
        <button className="icon-btn" disabled={!canUndo} title={`Undo in ${historyName} (Ctrl+Z)`} onClick={() => runEditorHistory('undo', undo)}>
          <Undo2 size={16} />
        </button>
        <button className="icon-btn" disabled={!canRedo} title={`Redo in ${historyName} (Ctrl+Y)`} onClick={() => runEditorHistory('redo', redo)}>
          <Redo2 size={16} />
        </button>
        <button className="icon-btn" title={place ? 'Back into the main window' : 'file' in view ? 'Back into the main window, in Code' : 'sourceControl' in view ? 'Close, and show the Project place, where Git is a tab' : isDesign(view) ? 'Close and return to Parts' : 'Close, and show it in the robot in the main window'} onClick={() => void request('window.dock')}>
          <PanelTopClose size={16} />
        </button>
      </div>
    </header>
  );
}
