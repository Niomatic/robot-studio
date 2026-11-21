import { Bug, ChevronDown, Download, FilePlus, FolderOpen, FolderTree, Library, PackageOpen, Table } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { joints } from '@core/joints';
import { CloneProjectDialog, type CloneSource } from '@/features/project/versioning/CloneProjectDialog';
import { dispatch, request, useApp, useLookup } from '@/state/store';
import { TextField } from '@/ui/TextField';

/** What the robot is for, in the owner's words. Agents read it too. */
function Description() {
  const description = useApp((s) => s.project!.description);
  const [text, setText] = useState(description);
  useEffect(() => setText(description), [description]);
  return (
    <textarea
      className="input"
      rows={3}
      value={text}
      placeholder="What is this robot for? Agents read this too."
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.stopPropagation()}
      onBlur={() => text !== description && void dispatch({ type: 'project.meta', description: text })}
    />
  );
}

/** The project's name in the top bar; clicking it opens what can be done with the project as a whole. */
export function ProjectMenu() {
  const project = useApp((s) => s.project)!;
  const desktop = useApp((s) => s.info?.desktop);
  const connected = useApp((s) => s.connected);
  const samples = useApp((s) => s.info?.samples) ?? [];
  const setWorkspace = useApp((s) => s.setWorkspace);
  const version = useApp((s) => s.info?.version);
  const filePath = useApp((s) => s.filePath);
  const toast = useApp((s) => s.toast);
  const setDrawer = useApp((s) => s.setDrawer);
  const setLibraries = useApp((s) => s.setLibrariesDialog);
  const lookup = useLookup();
  const [open, setOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState<CloneSource | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const mass = useMemo(() => (open ? totalMass(buildBom(project, lookup)) : 0), [open, project, lookup]);
  const showClone = cloneSource?.projectId === project.id && cloneSource.filePath === filePath;

  useEffect(() => {
    if (!showClone) setCloneSource(null);
  }, [showClone]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const run = (fn: () => unknown) => () => {
    setOpen(false);
    void fn();
  };

  return (
    <div className="menu-wrap" ref={ref}>
      <button className="project-btn" type="button" ref={trigger} aria-expanded={open} onClick={() => setOpen(!open)} title="Project">
        <span className="name">{project.name}</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="menu">
          <TextField className="input" value={project.name} onCommit={(next) => void dispatch({ type: 'project.meta', name: next })} />
          <Description />
          <div className="about">
            {project.parts.length} parts · {mass >= 1000 ? `${(mass / 1000).toFixed(2)} kg` : `${mass} g`} · {joints(project).length} joints · {project.nets.length} connections · {project.firmware.length} code files
          </div>
          <button onClick={run(() => setDrawer('bom'))} title="Everything to buy and everything to make">
            <Table size={14} /> Parts list
          </button>
          <hr />
          <button onClick={run(() => request('project.new', { name: 'Untitled robot' }))}>
            <FilePlus size={14} /> New project
          </button>
          {samples.map((sample) => (
            <button key={sample.id} onClick={run(() => request('project.sample', { id: sample.id }))} title={`${sample.description} — opened as a copy, a project of its own`}>
              <Bug size={14} /> Open sample · {sample.name}
            </button>
          ))}
          <button disabled={!desktop} onClick={run(() => request('project.open'))} title="A project folder's project.rsproj, or an exported .robotstudio file (unpacked into the projects folder)">
            <FolderOpen size={14} /> Open project…
          </button>
          <button type="button" disabled={!connected} onClick={run(() => {
            trigger.current?.focus();
            setCloneSource({ projectId: project.id, filePath });
          })}>
            <Download size={14} aria-hidden="true" /> Clone project…
          </button>
          <button
            disabled={!desktop}
            title="The whole project as one .robotstudio file, to send or keep: Open project… opens it again"
            onClick={run(async () => {
              const r = await request<{ path?: string }>('project.export');
              if (r?.path) toast('info', `Exported to ${r.path}`);
            })}
          >
            <PackageOpen size={14} /> Export project…
          </button>
          <button onClick={run(() => {
            useApp.setState({ projectTab: 'explorer' });
            setWorkspace('project');
          })} title="Every file of the project, in its standard folders">
            <FolderTree size={14} /> Project files
          </button>
          <button onClick={run(() => setLibraries(true))} title="The libraries of standard parts — bearings, board components — and adding more from an address">
            <Library size={14} /> Libraries…
          </button>
          <hr />
          <div className="about" title={filePath}>
            Saved automatically to the folder {filePath.split(/[\\/]/).slice(-2, -1)[0]} · Robot Studio {version}
          </div>
        </div>
      )}
      {showClone && <CloneProjectDialog source={cloneSource} close={() => setCloneSource(null)} />}
    </div>
  );
}
