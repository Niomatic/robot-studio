import { CodeXml, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { addModule } from '@/features/add/addModule';
import { useApp } from '@/state/store';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { CodeEditor } from './editor/CodeEditor';
import { useBuildMarkers } from './editor/useBuildMarkers';
import { useSourceModels } from './editor/useSourceModels';
import { GitWindow } from './git/GitWindow';
import { place, runAction } from './ide/actions';
import { Breadcrumbs } from './ide/Breadcrumbs';
import { useCode } from './ide/codeStore';
import { filesOf, useControllers } from './ide/controllers';
import { EditorTabs } from './ide/EditorTabs';
import { InspectionWidget } from './ide/InspectionWidget';
import { MainToolbar } from './ide/MainToolbar';
import { StatusLine } from './ide/StatusLine';
import { ToolStripe } from './ide/ToolStripe';
import { useMarkers } from './ide/useMarkers';
import { usePlaceKeys } from './ide/usePlaceKeys';
import { CodePopups } from './popups/CodePopups';
import { ToolWindows } from './windows/ToolWindows';
import { useDebouncedSave } from './useDebouncedSave';
import './code.css';

function NoControllers() {
  return (
    <div className="view">
      <div className="empty">
        <div className="box">
          <div className="ico">
            <CodeXml size={26} />
          </div>
          <h3>No controller to program</h3>
          <p>Firmware belongs to a programmable board. Add one and its sketch appears here, with a pin map generated from your wiring.</p>
          <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
            <button className="btn" onClick={() => void addModule('controller.arduino-nano')}>
              Arduino Nano
            </button>
            <button className="btn" onClick={() => void addModule('controller.esp32-devkit-v1')}>
              ESP32 DevKit
            </button>
            <button className="btn" onClick={() => void addModule('controller.raspberry-pi-pico')}>
              Pi Pico
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The Code place, built like a JetBrains IDE (brief 116): a main toolbar, tool windows on
 * stripes at the edges, editor tabs over one Monaco editor with clangd behind it, breadcrumbs
 * and a status line — JetBrains' keys throughout, the app's two themes.
 */
export function FirmwareView() {
  const controllers = useControllers();
  const project = useApp((s) => s.project)!;
  const filePath = useApp((s) => s.filePath);
  const active = useCode((s) => s.active);
  const gitOpen = useCode((s) => s.open.left === 'git');
  const authors = useCode((s) => s.authors);
  const saver = useDebouncedSave();
  const root = useRef<HTMLDivElement>(null);
  const markers = useMarkers();
  const [picking, setPicking] = useState(false);
  const [gitHost, setGitHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    place.saver = saver;
    return () => { if (place.saver === saver) place.saver = null; };
  }, [saver]);
  useEffect(() => { saver.forget(); }, [saver, project.id]);
  useSourceModels(saver);
  useBuildMarkers();
  usePlaceKeys(root);

  // Nothing open yet: the selected controller's first file, else the first controller's.
  useEffect(() => {
    if (active || !controllers.length) return;
    const selected = useApp.getState().selection;
    const c = controllers.find((x) => selected.includes(x.part.id)) ?? controllers[0];
    useCode.getState().openFile(filesOf(c, project.firmware)[0]);
  }, [active, controllers, project.firmware]);

  // A line asked for from elsewhere (a step of a motion's flow, a definition, an agent): open it there.
  const codeTarget = useApp((s) => s.codeTarget);
  useEffect(() => {
    if (!codeTarget) return;
    const { tool, ...at } = codeTarget;
    useCode.getState().openFile({ partId: at.partId, path: at.path }, { line: at.line });
    if (tool) useCode.getState().showTool(tool);
    useApp.getState().openCode(null);
  }, [codeTarget]);

  const controller = controllers.find((c) => c.part.id === active?.partId) ?? controllers[0] ?? null;
  const problems = markers.filter((m) => m.partId === controller?.part.id && m.severity !== 'info').length;
  const agent = Object.values(authors).filter((a) => a.marks.includes('agent')).length;

  return (
    <div className="ide" ref={root}>
      <MainToolbar controller={controller} onPickController={() => setPicking(true)} />
      <div className="ide-body workspace-dock-area">
        <ToolStripe edge="left" badges={{ problems }} />
        {gitOpen
          ? <GitWindow key={`${project.id}:${filePath}`} saver={saver} diffHost={gitHost} />
          : <ToolWindows side="left" controllers={controllers} controller={controller} markers={markers} />}
        <div className="ide-center">
          <div className="ide-editor">
            <EditorTabs />
            <Breadcrumbs />
            <div className="ide-editor-area">
              {controller ? (
                <>
                  <CodeEditor />
                  <InspectionWidget markers={markers} />
                  {!active && <div className="ide-editor-empty">Open a file in Project (Alt+1), or find one with Ctrl+Shift+N.</div>}
                </>
              ) : <NoControllers />}
              <div className="code-git-slot" ref={setGitHost} />
            </div>
          </div>
          <ToolWindows side="bottom" controllers={controllers} controller={controller} markers={markers} />
        </div>
        <ToolWindows side="right" controllers={controllers} controller={controller} markers={markers} />
        <ToolStripe edge="right" badges={{ agent }} />
        <WorkspaceDock label="Code tools">
          <button className="tool" title="Search Everywhere — files, symbols, actions (Shift Shift)" onClick={() => runAction('searchEverywhere')}>
            <Search size={15} /> Search <kbd>⇧⇧</kbd>
          </button>
        </WorkspaceDock>
      </div>
      <StatusLine controller={controller} />
      <CodePopups controllers={controllers} picking={picking} onPicked={() => setPicking(false)} />
    </div>
  );
}
