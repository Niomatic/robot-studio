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

/**
 * What the pills of the top bar open: the problems the checks found, what the agent did,
 * and the parts list. A panel over the work, closed until asked for.
 */
export function InsightPanel() {
  const tab = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  const setMcpDialog = useApp((s) => s.setMcpDialog);
  if (!tab) return null;
  return (
    <div className="insight float">
      <div className="bottom-tabs">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`bottom-tab ${tab === id ? 'active' : ''}`} onClick={() => setDrawer(id)}>
            <Icon size={13} /> {label}
          </button>
        ))}
        <span className="grow" />
        {tab === 'activity' && (
          <button className="btn ghost sm" onClick={() => setMcpDialog(true)}>
            How an agent connects
          </button>
        )}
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
