import { Check, CircuitBoard, ClipboardList, FolderOpen, Loader, PackageCheck, Slice, Warehouse, type LucideIcon } from 'lucide-react';
import { nextCheck, type MakeAction, type MakeCheck } from './makeProgress';

const ICON: Record<MakeCheck['id'], LucideIcon> = { described: ClipboardList, machines: Warehouse, boards: CircuitBoard, sliced: Slice, files: PackageCheck };

/**
 * What to do next in the Make step (brief 203), at the top of the sheet: the one thing to do now with its button, and
 * under it the whole path — the parts described, the machines, the slicing, the files — each done or still to come.
 */
export function MakeNext({ checks, act, busy }: { checks: MakeCheck[]; act(action: MakeAction): void; busy: string | null }) {
  const next = nextCheck(checks);
  const done = checks.every((c) => c.state === 'done');
  const Icon = done ? FolderOpen : ICON[next.id];
  const working = busy !== null && (next.action?.kind === 'slice' || next.action?.kind === 'export');
  return (
    <section className={`mk-next ${done ? 'done' : ''}`}>
      <div className="mk-next-main">
        <span className="mk-next-icon">
          <Icon size={19} />
        </span>
        <span className="mk-next-text">
          <span className="mk-next-k">{done ? 'Ready to make' : 'Next step'}</span>
          <b>{next.title}</b>
          <i>{next.text}</i>
        </span>
        {next.action && next.button && (
          <button className={`btn ${done ? '' : 'primary'} mk-next-go`} disabled={working} onClick={() => act(next.action!)}>
            {working && <Loader size={14} className="spin" />}
            {working ? busy : next.button}
          </button>
        )}
      </div>
      <ol className="mk-path" aria-label="The path of this step">
        {checks.map((c, i) => (
          <li key={c.id} className={c.state} title={c.title}>
            <span className="mk-path-n">{c.state === 'done' ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
            <span className="mk-path-label">{c.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
