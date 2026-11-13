import { Bot, Check, ChevronDown, ChevronUp, ListChecks, Table, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { CATEGORY_LABEL, PROCESS_LABEL } from '@core/types';
import { useApp, useIssues, useLookup } from '../store';
import { ChecksPanel } from './ChecksPanel';

type Tab = 'activity' | 'checks' | 'bom';

function Activity() {
  const activity = useApp((s) => s.activity);
  const setMcpDialog = useApp((s) => s.setMcpDialog);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // scrollIntoView returns a Promise in current Chromium — it must not leak out of the effect.
    end.current?.scrollIntoView({ block: 'end' });
  }, [activity.length]);
  if (!activity.length) {
    return (
      <div className="bottom-empty">
        No agent has called a tool yet.{' '}
        <a style={{ color: 'var(--agent)', cursor: 'pointer' }} onClick={() => setMcpDialog(true)}>
          Connect an AI agent
        </a>{' '}
        to the built-in MCP server and its work shows up here, live.
      </div>
    );
  }
  return (
    <>
      {activity.map((a) => (
        <div className="log-row" key={a.id} title={a.error ?? a.summary}>
          <span className="t">{new Date(a.time).toLocaleTimeString([], { hour12: false })}</span>
          {a.ok ? <Check size={12} style={{ color: 'var(--ok)' }} /> : <X size={12} style={{ color: 'var(--err)' }} />}
          <span className={`tool ${a.write ? '' : 'read'}`}>{a.tool}</span>
          <span className={`args ${a.ok ? '' : 'err'}`}>{a.ok ? a.summary : a.error}</span>
          <span className="ms">{a.ms} ms</span>
        </div>
      ))}
      <div ref={end} />
    </>
  );
}

const SOURCING = { buy: 'Buy — standard parts', make: 'Make — custom parts' } as const;

/** Bill of materials of the whole robot, or of the sub-assembly the views are drilled into. */
function Bom() {
  const project = useApp((s) => s.project)!;
  const focus = useApp((s) => s.focusAssembly);
  const lookup = useLookup();
  const select = useApp((s) => s.select);
  const lines = useMemo(() => buildBom(project, lookup, focus), [project, lookup, focus]);
  if (!lines.length) return <div className="bottom-empty">The bill of materials fills in as you add parts.</div>;
  const scope = project.assemblies.find((a) => a.id === focus)?.name;
  return (
    <table className="table">
      <thead>
        <tr>
          <th className="num">Qty</th>
          <th>Module</th>
          <th>Category</th>
          <th>How it is made</th>
          <th>References</th>
          <th className="num">Mass (g)</th>
        </tr>
      </thead>
      {(['buy', 'make'] as const).map((sourcing) => {
        const group = lines.filter((l) => l.sourcing === sourcing);
        if (!group.length) return null;
        return (
          <tbody key={sourcing}>
            <tr className="group">
              <td colSpan={6}>
                {SOURCING[sourcing]} · {group.reduce((n, l) => n + l.quantity, 0)}
              </td>
            </tr>
            {group.map((l) => (
              <tr key={l.moduleId} onClick={() => select(l.refs)} style={{ cursor: 'pointer' }}>
                <td className="num strong">{l.quantity}</td>
                <td className="strong">{l.name}</td>
                <td>{CATEGORY_LABEL[l.category]}</td>
                <td>{l.manufacturing ? `${PROCESS_LABEL[l.manufacturing.process]}${l.manufacturing.material ? ` · ${l.manufacturing.material}` : ''}` : '—'}</td>
                <td className="mono">{l.refs.join(', ')}</td>
                <td className="num">{l.mass_g !== undefined ? Math.round(l.mass_g * l.quantity * 10) / 10 : '—'}</td>
              </tr>
            ))}
          </tbody>
        );
      })}
      <tfoot>
        <tr>
          <td className="num">{lines.reduce((n, l) => n + l.quantity, 0)}</td>
          <td colSpan={4}>Total{scope ? ` — ${scope} only` : ''}</td>
          <td className="num">{totalMass(lines)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

export function BottomPanel() {
  const activityCount = useApp((s) => s.activity.length);
  const [tab, setTab] = useState<Tab>('activity');
  const [collapsed, setCollapsed] = useState(false);
  const issues = useIssues();
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;

  const pick = (t: Tab) => {
    setTab(t);
    setCollapsed(false);
  };

  return (
    <div className={`bottom ${collapsed ? 'collapsed' : ''}`}>
      <div className="bottom-tabs">
        <button className={`bottom-tab ${tab === 'activity' && !collapsed ? 'active' : ''}`} onClick={() => pick('activity')}>
          <Bot size={13} style={{ color: 'var(--agent)' }} /> Agent activity {activityCount > 0 && <span className="n">{activityCount}</span>}
        </button>
        <button className={`bottom-tab ${tab === 'checks' && !collapsed ? 'active' : ''}`} onClick={() => pick('checks')}>
          <ListChecks size={13} /> Checks
          {errors > 0 && <span className="n err">{errors}</span>}
          {warnings > 0 && <span className="n warn">{warnings}</span>}
        </button>
        <button className={`bottom-tab ${tab === 'bom' && !collapsed ? 'active' : ''}`} onClick={() => pick('bom')}>
          <Table size={13} /> Bill of materials
        </button>
        <span className="grow" />
        <button className="icon-btn sm" title={collapsed ? 'Expand' : 'Collapse'} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>
      {!collapsed && (
        <div className="bottom-body">
          {tab === 'activity' && <Activity />}
          {tab === 'checks' && <ChecksPanel />}
          {tab === 'bom' && <Bom />}
        </div>
      )}
    </div>
  );
}
