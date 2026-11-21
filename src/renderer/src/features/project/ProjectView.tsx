import { FolderOpen, FolderSearch, FolderTree, GitBranch, PackageOpen } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { request, useApp } from '@/state/store';
import { WorkspaceDock } from '@/ui/WorkspaceDock';
import { ProjectExplorer } from './ProjectExplorer';
import { VersionHistory } from './VersionHistory';
import { formatBytes } from './treeModel';
import './project.css';

const TABS = [
  { id: 'explorer', label: 'Explorer', Icon: FolderTree },
  { id: 'git', label: 'Git', Icon: GitBranch },
] as const;
type ProjectTab = (typeof TABS)[number]['id'];

export function ProjectView() {
  const projectId = useApp((s) => s.project!.id);
  const projectName = useApp((s) => s.project!.name);
  const filePath = useApp((s) => s.filePath);
  const desktop = useApp((s) => s.info?.desktop);
  const tab = useApp((s) => s.projectTab);
  const [visitedGit, setVisitedGit] = useState(tab === 'git');
  const id = useId();

  const select = (next: ProjectTab) => {
    if (next === 'git') setVisitedGit(true);
    useApp.setState({ projectTab: next });
  };
  const tabKeys = (event: KeyboardEvent<HTMLButtonElement>, from: ProjectTab) => {
    let next: ProjectTab;
    if (event.key === 'Home') next = 'explorer';
    else if (event.key === 'End') next = 'git';
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') next = from === 'explorer' ? 'git' : 'explorer';
    else return;
    event.preventDefault();
    event.stopPropagation();
    select(next);
    document.getElementById(`${id}-${next}-tab`)?.focus();
  };
  const exportProject = async () => {
    const out = await request<{ path?: string; bytes?: number }>('project.export');
    if (out?.path) useApp.getState().toast('info', `Exported to ${out.path} (${formatBytes(out.bytes ?? 0)})`);
  };

  return (
    <div className="project-place workspace-dock-area">
      <div className="project-layout">
        <header className="project-toolbar">
          <div className="project-identity">
            <span className="project-mark"><FolderOpen size={19} aria-hidden="true" /></span>
            <div><strong title={projectName}>{projectName}</strong><small>Project</small></div>
          </div>
          <div className="seg project-tabs" role="tablist" aria-label="Project views">
            {TABS.map(({ id: name, label, Icon }) => (
              <button key={name} type="button" role="tab" id={`${id}-${name}-tab`} aria-controls={`${id}-${name}`}
                className={tab === name ? 'on' : ''} aria-selected={tab === name} tabIndex={tab === name ? 0 : -1}
                onClick={() => select(name)} onKeyDown={(event) => tabKeys(event, name)}>
                <Icon size={15} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </header>
        <section className="project-panel project-explorer" id={`${id}-explorer`} role="tabpanel" aria-labelledby={`${id}-explorer-tab`} hidden={tab !== 'explorer'}>
          <ProjectExplorer key={`${projectId}:${filePath}`} active={tab === 'explorer'} show={() => select('explorer')} />
        </section>
        <section className="project-panel project-git" id={`${id}-git`} role="tabpanel" aria-labelledby={`${id}-git-tab`} hidden={tab !== 'git'}>
          {(visitedGit || tab === 'git') && (
            <VersionHistory key={`${projectId}:${filePath}`} id={`${id}-source-control`} projectId={projectId} filePath={filePath} active={tab === 'git'} />
          )}
        </section>
      </div>
      <WorkspaceDock label="Project tools">
        <button className="tool" type="button" disabled={!desktop} title="Open a Robot Studio project" onClick={() => void request('project.open')}>
          <FolderOpen size={15} aria-hidden="true" /> Open…
        </button>
        <button className="tool" type="button" disabled={!desktop} title="Export the whole project as a .robotstudio file" onClick={() => void exportProject()}>
          <PackageOpen size={15} aria-hidden="true" /> Export…
        </button>
        <button className="tool" type="button" disabled={!desktop} aria-label="Open project folder in Windows Explorer" title="Open project folder in Windows Explorer"
          onClick={() => void request('project.reveal')}>
          <FolderSearch size={15} aria-hidden="true" /> Folder
        </button>
      </WorkspaceDock>
    </div>
  );
}
