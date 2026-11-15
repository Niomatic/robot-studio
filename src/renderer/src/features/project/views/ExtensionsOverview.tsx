import { ExternalLink, Play } from 'lucide-react';
import { actionCommand, describeAction, extensionPath, extensionTarget } from '@core/extensions';
import type { Extension } from '@core/types';
import { ToolAvatar } from '@/features/build/ToolAvatar';
import { useApp } from '@/state/store';
import { Block, FileLink, Page, Stats, plural, type OverviewProps } from './blocks';

/**
 * The apps and tools made for this robot (brief 133), as the project keeps them: what each is and is
 * for, what every button of it starts, and its files. Shown for extensions.json — all of them — and
 * for a file of one of them — that one. They are run in Build, never from here.
 */
export function ExtensionsOverview({ file, listing, go }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const all = project.extensions ?? [];
  // A file of an extension shows the extension it belongs to.
  const shown = file.kind === 'extension-file' ? all.filter((e) => e.id === file.id) : all;
  const own = (e: Extension) => (file.kind === 'extension-file' ? file.path.slice(extensionPath(e.id).length + 1) : null);

  return (
    <Page lead="Programs made for this robot that run on a computer — a control panel, the installer of one board, a script that builds its system image. Their files are kept as they are, in a folder each; they are run from Build → Apps & tools.">
      {file.kind !== 'extension-file' && (
        <Stats
          items={[
            { value: all.length, label: all.length === 1 ? 'app or tool' : 'apps and tools' },
            { value: all.reduce((n, e) => n + e.actions.length, 0), label: 'buttons' },
            { value: all.reduce((n, e) => n + e.files.length, 0), label: 'files' },
          ]}
        />
      )}
      <Block title={file.kind === 'extension-file' ? 'This file belongs to' : 'Apps & tools'} flat>
        {shown.length ? (
          <div className="pv-stack">
            {shown.map((e) => {
              const target = extensionTarget(project, e);
              return (
                <article key={e.id} className="pv-connection">
                  <header>
                    <ToolAvatar extension={e} size={40} />
                    <span className="pv-row-main">
                      <b>{e.title}</b>
                      <span>
                        {target ? `For ${target} · ` : ''}
                        <span className="mono">{extensionPath(e.id)}/</span>
                      </span>
                    </span>
                  </header>
                  {e.description && <p className="pv-effect">{e.description}</p>}
                  {e.actions.map((a) => (
                    <div key={a.id} className={`pv-app-button ${a.kind !== 'code' && a.file === own(e) ? 'this' : ''}`}>
                      <span className="pv-tag">
                        {a.kind === 'open' ? <ExternalLink size={12} /> : <Play size={12} />}
                        {a.label}
                      </span>
                      <span className="pv-row-main">
                        <span className="mono">{actionCommand(a)}</span>
                        <span>{a.detail ?? describeAction(project, a)}</span>
                      </span>
                    </div>
                  ))}
                  {!e.actions.length && <span className="pv-sub">No button: it keeps files with the project.</span>}
                  <footer>
                    <span className="pv-sub">{plural(e.files.length, 'file')}</span>
                    {e.files.slice(0, 24).map((path) => (
                      <FileLink key={path} path={listing.files.find((f) => f.path === extensionPath(e.id, path))?.path} go={go}>
                        <span className="mono">{path}</span>
                      </FileLink>
                    ))}
                    {e.files.length > 24 && <span className="pv-sub">and {e.files.length - 24} more</span>}
                  </footer>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="pv-card">
            <div className="pv-none">No app or tool has been made for this robot. An agent adds one when the robot needs it (set_extension); it then appears in Build.</div>
          </div>
        )}
      </Block>
    </Page>
  );
}
