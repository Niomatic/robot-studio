import { Boxes, CodeXml, Orbit, Play } from 'lucide-react';
import { GROUP_INFO, PART_GROUPS } from '@core/groups';
import type { ProjectSummary } from '@core/projectSummary';

/** The robot's parts by standard group, as one thin bar in the groups' colours. */
export function GroupBar({ groups }: { groups: ProjectSummary['groups'] }) {
  const shown = PART_GROUPS.filter((g) => groups[g] > 0);
  return (
    <div className="group-bar" title={shown.map((g) => `${GROUP_INFO[g].label}: ${groups[g]}`).join(' · ') || 'No parts yet'}>
      {shown.map((g) => (
        <span key={g} style={{ flexGrow: groups[g], background: `var(--group-${g})` }} />
      ))}
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Parts, joints, motions and code files, each with its icon. */
export function ProjectStats({ summary }: { summary: ProjectSummary }) {
  const facts = [
    { icon: Boxes, n: summary.parts, word: 'part' },
    { icon: Orbit, n: summary.joints, word: 'joint' },
    { icon: Play, n: summary.motions, word: 'motion' },
    { icon: CodeXml, n: summary.codeFiles, word: 'code file' },
  ];
  return (
    <div className="project-stats">
      {facts.map(({ icon: Icon, n, word }) => (
        <span key={word} title={plural(n, word)}>
          <Icon size={12} />
          {n}
        </span>
      ))}
    </div>
  );
}
