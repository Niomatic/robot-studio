import { CircleCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ELECTRICAL_RULES, reviewElectrical } from '@core/electricalReview';
import type { Severity } from '@core/rules';
import { useApp, useLookup } from '@/state/store';
import { NavTreeGroup, NavTreeItem } from '@/features/board/navigator/NavTree';

const TONE: Record<Severity, string> = { error: 'var(--err)', warning: 'var(--warn)', info: 'var(--text-3)' };
const v = (volts: number) => `${Math.round(volts * 100) / 100} V`;

/**
 * The design review (brief 196, B) at the top of the Check panel: worked out as the design changes, from what its parts' data
 * states — the rails and their voltages in one line, then what the rules found, by rule, each a click away on its page.
 */
export function ElectricalReviewSection({ show }: { show(parts: string[]): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const review = useMemo(() => reviewElectrical(project, lookup), [project.parts, project.nets, lookup]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const groups = ELECTRICAL_RULES.map((rule) => ({ rule, issues: review.issues.filter((issue) => issue.rule === rule.id) })).filter((group) => group.issues.length);
  const rails = review.rails.filter((rail) => rail.volts !== null);
  return <section className="schematic-review" aria-label="Design review">
    <h4 className="schematic-erc-section">Design review<span>as you edit</span>
      {review.counts.error > 0 && <em className="err">{review.counts.error} {review.counts.error === 1 ? 'error' : 'errors'}</em>}
      {review.counts.warning > 0 && <em className="warn">{review.counts.warning} {review.counts.warning === 1 ? 'warning' : 'warnings'}</em>}
      {review.counts.info > 0 && <em>{review.counts.info} {review.counts.info === 1 ? 'note' : 'notes'}</em>}
    </h4>
    {rails.length > 0 && <div className="schematic-review-rails" title="The supply rails, and the voltages the parts' data gives them">
      {rails.map((rail) => <span key={rail.net} title={rail.from === 'name' ? 'Read from its name: no supply output on it' : rail.sources.map((source) => source.pin).join(', ')}><b>{rail.net}</b>{v(rail.volts!)}{rail.peak ? `–${v(rail.peak)}` : ''}{rail.from === 'name' ? '?' : ''}</span>)}
    </div>}
    {!groups.length && <div className="schematic-review-clean"><CircleCheck size={14} />Nothing found in supplies, levels, pull-ups, decoupling, ratings and currents, as the parts' data states them.</div>}
    {groups.map(({ rule, issues }) => {
      const worst = issues[0].severity, first = worst !== 'info';
      return <NavTreeGroup key={rule.id} label={rule.title} detail={rule.what} tone={TONE[worst]} count={issues.length} open={open[rule.id] ?? first} toggle={() => setOpen((now) => ({ ...now, [rule.id]: !(now[rule.id] ?? first) }))}>
        {issues.map((issue, i) => {
          const key = `${rule.id}:${i}`;
          return <NavTreeItem key={key}>
            <button className={'schematic-erc-row' + (picked === key ? ' on' : '')} onClick={() => { setPicked(key); if (issue.parts.length) show(issue.parts); }}>
              <span className={'schematic-erc-dot ' + (issue.severity === 'error' ? 'err' : issue.severity === 'warning' ? 'warn' : 'info')} />
              <span><b>{issue.pins?.join(', ') || issue.nets?.join(', ') || issue.parts.join(', ')}</b><small>{issue.message}</small></span>
            </button>
          </NavTreeItem>;
        })}
      </NavTreeGroup>;
    })}
  </section>;
}
