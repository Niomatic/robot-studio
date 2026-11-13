import { useMemo } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { joints } from '@core/joints';
import { useApp, useIssues, useLookup, type DrawerTab } from '@/state/store';

/** One quiet line under everything: is it live, how big is the robot, and the doors to the drawer. */
export function StatusStrip() {
  const connected = useApp((s) => s.connected);
  const project = useApp((s) => s.project)!;
  const filePath = useApp((s) => s.filePath);
  const version = useApp((s) => s.info?.version);
  const activity = useApp((s) => s.activity.length);
  const drawer = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  const lookup = useLookup();
  const issues = useIssues();
  const mass = useMemo(() => totalMass(buildBom(project, lookup)), [project, lookup]);
  const jointCount = useMemo(() => joints(project).length, [project]);
  const problems = issues.filter((i) => i.severity !== 'info').length;
  const door = (tab: DrawerTab, label: string, count?: number, tone = '') => (
    <button className={`door ${drawer === tab ? 'on' : ''} ${tone}`} onClick={() => setDrawer(drawer === tab ? null : tab)}>
      {label}
      {count !== undefined && <b>{count}</b>}
    </button>
  );
  return (
    <footer className="statusbar">
      <span className={`item ${connected ? '' : 'err'}`}>
        <span className="dot" style={{ color: connected ? 'var(--ok)' : 'var(--err)' }} />
        {connected ? 'Live' : 'Reconnecting…'}
      </span>
      <span className="item">{project.parts.length} parts</span>
      {mass > 0 && <span className="item">{mass >= 1000 ? `${(mass / 1000).toFixed(2)} kg` : `${mass} g`}</span>}
      {jointCount > 0 && <span className="item">{jointCount} joints</span>}
      <span className="grow" />
      {door('problems', 'Problems', problems, problems ? 'err' : '')}
      {door('activity', 'Agent activity', activity)}
      {door('bom', 'Parts list')}
      <span className="item" title={`Saved automatically to ${filePath}`}>
        <span className="path">{filePath.split(/[\\/]/).pop()}</span>
      </span>
      <span className="item">v{version}</span>
    </footer>
  );
}
