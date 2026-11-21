import { Activity, Boxes, CodeXml, Gamepad2, Network, Workflow } from 'lucide-react';
import { useMemo } from 'react';
import { GROUP_INFO, PART_GROUPS, groupCounts } from '@core/groups';
import { joints } from '@core/joints';
import { useApp, useLookup } from '@/state/store';
import type { FolderNode } from '../treeModel';
import { fileOf, type OverviewProps } from './blocks';
import { ProjectCover } from './cover/ProjectCover';
import { ProjectIdentity } from './ProjectIdentity';
import { ProjectPackageContents } from './ProjectPackageContents';
import './projectOverview.css';

export function ProjectOverview({ root, listing, go }: OverviewProps & { root: FolderNode }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const counts = useMemo(() => groupCounts(project, lookup), [project, lookup]);
  const jointCount = useMemo(() => joints(project).length, [project]);
  const groups = PART_GROUPS.filter((group) => counts[group]);
  const folder = (path: string) => listing.files.some((item) => item.path.startsWith(`${path}/`)) ? path : undefined;
  const metrics = [
    { value: project.parts.length, label: 'Parts', Icon: Boxes, path: fileOf.kind(listing, 'assembly') },
    { value: jointCount, label: 'Joints', Icon: Workflow, path: fileOf.kind(listing, 'mates') },
    { value: project.motions.length, label: 'Motions', Icon: Activity, path: folder('mechanical/motions') },
    { value: project.nets.length, label: 'Nets', Icon: Network, path: fileOf.kind(listing, 'nets') },
    { value: project.firmware.length, label: 'Code files', Icon: CodeXml, path: folder('code') },
    { value: project.controls.length, label: 'Controls', Icon: Gamepad2, path: fileOf.kind(listing, 'controls') },
  ];

  return (
    <div className="project-overview">
      <div className="project-overview-body">
        <section className="project-overview-hero" aria-label="Project details and image">
          <ProjectIdentity />
          <ProjectCover />
        </section>
        <div className="project-overview-metrics" role="group" aria-label="Robot statistics">
          {metrics.map(({ value, label, Icon, path }) => {
            const contents = <><Icon size={16} aria-hidden="true" /><span><b>{value}</b><small>{label}</small></span></>;
            return path
              ? <button key={label} type="button" onClick={() => go(path)}>{contents}</button>
              : <div key={label}>{contents}</div>;
          })}
        </div>
        {!!groups.length && <ul className="project-overview-groups" aria-label="Parts by group">
          {groups.map((group) => <li key={group}>
            <i style={{ background: `var(--group-${group})` }} aria-hidden="true" />
            {GROUP_INFO[group].label} {counts[group]}
          </li>)}
        </ul>}
        <ProjectPackageContents root={root} files={listing.files} go={go} />
      </div>
    </div>
  );
}
