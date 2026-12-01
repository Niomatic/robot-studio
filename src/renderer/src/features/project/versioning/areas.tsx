import { Box, BrainCircuit, CircuitBoard, FileCode2, FolderCog, Library, type LucideIcon } from 'lucide-react';
import { VERSION_AREAS, type AreaTotal, type VersionArea } from '@core/versioning/areas';
import './sourceControl.css';

/** How each engineering area looks in Source Control (brief 271): the colours its places already use. */
export const AREA_LOOK: Record<VersionArea, { Icon: LucideIcon; color: string }> = {
  mechanical: { Icon: Box, color: 'var(--make)' },
  electronics: { Icon: CircuitBoard, color: 'var(--group-electronics)' },
  code: { Icon: FileCode2, color: 'var(--folder-code)' },
  ai: { Icon: BrainCircuit, color: 'var(--lane-6)' },
  library: { Icon: Library, color: 'var(--group-structure)' },
  project: { Icon: FolderCog, color: 'var(--text-3)' },
};

export const areaInfo = (area: VersionArea) => VERSION_AREAS.find(({ id }) => id === area)!;

export function AreaIcon({ area, size = 14 }: { area: VersionArea; size?: number }) {
  const { Icon, color } = AREA_LOOK[area];
  return <Icon size={size} style={{ color }} aria-hidden="true" />;
}

/** "+12 −3": the lines a file or an area gained and lost; nothing when they were not counted. */
export function LineCounts({ added, deleted }: { added?: number; deleted?: number }) {
  if (added === undefined && deleted === undefined) return null;
  return (
    <span className="git-lines" aria-label={`${added ?? 0} lines added, ${deleted ?? 0} removed`}>
      <span className="git-added">+{added ?? 0}</span>
      <span className="git-deleted">−{deleted ?? 0}</span>
    </span>
  );
}

/** Each area's share of a change's files, as one bar. */
export function AreaBar({ totals }: { totals: AreaTotal[] }) {
  return (
    <div className="git-area-bar" role="img" aria-label={totals.map(({ area, files }) => `${areaInfo(area).label}: ${files} files`).join(', ')}>
      {totals.map(({ area, files }) => <span key={area} style={{ flexGrow: files, background: AREA_LOOK[area].color }} />)}
    </div>
  );
}
