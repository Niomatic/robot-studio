import { Cpu, Ellipsis, ExternalLink, FolderOpen, Gamepad2, Hammer, Loader, Play, Rocket, Square, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import { ROLE_LABEL, actionCommand, describeAction, extensionPath, extensionTarget } from '@core/extensions';
import type { Extension, ExtensionAction } from '@core/types';
import { formatBytes } from '@/features/project/treeModel';
import { request, useApp } from '@/state/store';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import { ToolAvatar } from './ToolAvatar';
import type { Tools } from './useExtensions';

/** One extension as an app (brief 133): what it is, what it is for, a button for each thing it does, and where its files are. */
export function ToolCard({ extension, tools }: { extension: Extension; tools: Tools }) {
  const project = useApp((s) => s.project)!;
  const run = useApp((s) => s.run);
  const desktop = useApp((s) => s.info?.desktop);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const facts = tools.state?.items[extension.id];
  const missing = new Set(facts?.missing ?? []);
  const target = extensionTarget(project, extension);
  // The console runs one job: this card's button, another one, or nothing.
  const busy = !!run?.running;
  const mine = busy && run.kind === 'tool' && run.extension === extension.id ? run.action : null;
  // A button that runs a controller's file shows as the console's Python run.
  const running = (a: ExtensionAction) => mine === a.id || (busy && a.kind === 'code' && run.kind === 'run' && run.partId === a.partId && run.path === a.path);

  const items: MenuItem[] = [
    { label: 'Show its folder', icon: <FolderOpen size={14} />, disabled: !desktop || !facts?.bytes, hint: desktop ? undefined : 'desktop app', run: () => tools.reveal(extension.id) },
    'separator',
    { label: 'Remove from the project', icon: <Trash2 size={14} />, disabled: !!mine, run: () => void tools.remove(extension) },
  ];
  const openMenu = (e: MouseEvent) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY });
  };

  return (
    <article className={`bd-tool ${mine ? 'running' : ''}`} id={`bd-tool-${extension.id}`} onContextMenu={openMenu}>
      <header className="bd-tool-head">
        <ToolAvatar extension={extension} />
        <div className="bd-tool-text">
          <h3>{extension.title}</h3>
          {target && (
            <span className="bd-tool-for" title="What it was made for">
              {extension.partId ? <Cpu size={11} /> : <Gamepad2 size={11} />}
              For {target}
            </span>
          )}
        </div>
        <button className="icon-btn sm" title="More" onClick={openMenu}>
          <Ellipsis size={15} />
        </button>
      </header>
      {extension.description && <p className="bd-tool-what">{extension.description}</p>}

      <div className="bd-tool-actions">
        {extension.actions.map((action, i) => {
          const gone = action.kind !== 'code' && missing.has(action.file);
          // A file is opened by the computer's own app: only the desktop window can ask for that.
          const noDesktop = action.kind === 'open' && tools.state?.canOpen === false;
          const on = running(action);
          // A button that builds the app or puts it where it runs says so by its icon (brief 174).
          const Icon = on ? Loader : gone ? TriangleAlert : action.kind === 'open' ? ExternalLink : action.role === 'build' ? Hammer : action.role === 'deploy' ? Rocket : Play;
          const role = action.role ? `${ROLE_LABEL[action.role]} — ` : '';
          // One program runs at a time; a page is opened whatever runs.
          const waits = busy && action.kind !== 'open';
          const why = gone ? `${action.file} is missing from its folder` : noDesktop ? 'Needs the desktop window' : waits && !on ? 'Another program is running: stop it first' : `${role}${action.detail ? `${action.detail}\n` : ''}${describeAction(project, action)}\n${actionCommand(action)}`;
          return (
            <button key={action.id} className={`btn ${i === 0 ? 'primary' : ''}`} disabled={gone || noDesktop || waits} title={why} onClick={() => void tools.press(extension.id, action.id)}>
              <Icon size={14} className={on ? 'spin' : ''} />
              {on ? 'Running…' : action.label}
            </button>
          );
        })}
        {busy && extension.actions.some(running) && (
          <button className="btn" title="Stop the program" onClick={() => void request('run.stop')}>
            <Square size={13} /> Stop
          </button>
        )}
        {!extension.actions.length && <span className="bd-tool-quiet">It has no button: it keeps files with the project.</span>}
      </div>

      <footer className="bd-tool-foot">
        <span className="mono" title={tools.state ? `${tools.state.folder}` : undefined}>
          {extensionPath(extension.id)}/
        </span>
        <span>
          {extension.files.length} {extension.files.length === 1 ? 'file' : 'files'}
          {facts ? ` · ${formatBytes(facts.bytes)}` : ''}
        </span>
        {missing.size > 0 && (
          <span className="bd-tool-missing" title={[...missing].join('\n')}>
            <TriangleAlert size={12} /> {missing.size} missing
          </span>
        )}
      </footer>
      {menu && <ContextMenu x={menu.x} y={menu.y} title={extension.title} items={items} close={() => setMenu(null)} />}
    </article>
  );
}
