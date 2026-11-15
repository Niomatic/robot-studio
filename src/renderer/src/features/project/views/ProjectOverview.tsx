import { Bot, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { groupCounts } from '@core/groups';
import { joints } from '@core/joints';
import { useRecent } from '@/features/home/useRecent';
import { useApp, useLookup } from '@/state/store';
import { FileIcon } from '../FileIcon';
import { FolderIcon } from '../FolderIcon';
import { formatBytes, type FolderNode, type PackageFile } from '../treeModel';
import { Block, GroupBar, Page, Stats, type OverviewProps } from './blocks';

const SHOWN = 5;
const day = (iso: string): string => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');

/** Every file in a folder and under it, in order. */
const within = (node: FolderNode): PackageFile[] => [...node.files, ...node.folders.flatMap(within)];

/** The manifest: the project at a glance — the robot, its numbers, and what each standard folder of its package holds. */
export function ProjectOverview({ root, go }: OverviewProps & { root: FolderNode }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const { list } = useRecent();
  const picture = list?.find((p) => p.current)?.thumbnail;
  const counts = useMemo(() => groupCounts(project, lookup), [project, lookup]);

  return (
    <Page wide>
      <div className="pv-hero">
        <div className="pv-hero-pic">{picture ? <img src={picture} alt="" draggable={false} /> : <Bot size={34} strokeWidth={1.5} />}</div>
        <div className="pv-hero-text">
          <h2>{project.name}</h2>
          <p>{project.description || 'No description yet — say what this robot is for in the project menu, so people and agents know.'}</p>
          <GroupBar counts={counts} />
          <span className="pv-sub">
            Started {day(project.createdAt)} · last changed {day(project.updatedAt)} · {root.count} files, {formatBytes(root.bytes)}
          </span>
        </div>
      </div>
      <Stats
        items={[
          { value: project.parts.length, label: 'parts' },
          { value: joints(project).length, label: 'joints' },
          { value: project.motions.length, label: 'motions' },
          { value: project.nets.length, label: 'nets' },
          { value: project.firmware.length, label: 'code files' },
          { value: project.controls.length, label: 'controls' },
        ]}
      />
      <Block title="What is in the package" aside="one folder per side of the robot" flat>
        <div className="project-tiles">
          {root.folders.map((folder) => {
            const files = within(folder);
            return (
              <section key={folder.path} className="project-tile">
                <header>
                  <FolderIcon path={folder.path} size={20} />
                  <span className="tile-name">{folder.label}</span>
                  <span className="tile-count">
                    {folder.count} {folder.count === 1 ? 'file' : 'files'} · {formatBytes(folder.bytes)}
                  </span>
                </header>
                {folder.what && <p className="tile-what">{folder.what}</p>}
                {files.slice(0, SHOWN).map((file) => (
                  <button key={file.path} className="tile-file" title={file.path} onClick={() => go(file.path)}>
                    <FileIcon kind={file.kind} size={13} />
                    <span className="tile-title">{file.title}</span>
                    {file.summary && <span className="tile-summary">{file.summary}</span>}
                    <ChevronRight size={12} className="tile-go" />
                  </button>
                ))}
                {files.length > SHOWN && <div className="tile-more">and {files.length - SHOWN} more</div>}
              </section>
            );
          })}
        </div>
      </Block>
    </Page>
  );
}
