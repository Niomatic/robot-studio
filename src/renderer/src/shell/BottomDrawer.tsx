import { Bot, ListChecks, Table, X, type LucideIcon } from 'lucide-react';
import { ActivityFeed } from '@/features/insight/ActivityFeed';
import { BomTable } from '@/features/insight/BomTable';
import { ChecksPanel } from '@/features/insight/ChecksPanel';
import { useApp, type DrawerTab } from '@/state/store';
import { ErrorBoundary } from './ErrorBoundary';

const TABS: { id: DrawerTab; label: string; icon: LucideIcon }[] = [
  { id: 'problems', label: 'Problems', icon: ListChecks },
  { id: 'activity', label: 'Agent activity', icon: Bot },
  { id: 'bom', label: 'Parts list', icon: Table },
];

/** The drawer under the workspace: closed until asked for, so the work keeps the room. */
export function BottomDrawer() {
  const tab = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  if (!tab) return null;
  return (
    <div className="bottom">
      <div className="bottom-tabs">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`bottom-tab ${tab === id ? 'active' : ''}`} onClick={() => setDrawer(id)}>
            <Icon size={13} /> {label}
          </button>
        ))}
        <span className="grow" />
        <button className="icon-btn sm" title="Close (Esc)" onClick={() => setDrawer(null)}>
          <X size={14} />
        </button>
      </div>
      <div className="bottom-body">
        <ErrorBoundary name="This panel" resetKey={tab}>
          {tab === 'problems' && <ChecksPanel />}
          {tab === 'activity' && <ActivityFeed />}
          {tab === 'bom' && <BomTable />}
        </ErrorBoundary>
      </div>
    </div>
  );
}
