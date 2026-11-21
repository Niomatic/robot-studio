import { Printer, ShoppingCart } from 'lucide-react';
import { refRanges, shoppingHtml, type BuyLine } from '@core/build';
import { GROUP_INFO } from '@core/groups';
import type { PartGroup } from '@core/types';
import { useLookup } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import { CATEGORY_ICON } from '@/ui/CategoryIcon';
import { PartThumb } from '@/ui/PartThumb';
import { SectionHead } from './SectionFolder';
import { ExportButton, SheetHead, type SheetProps } from './SheetHead';
import { printHtml } from './useBuild';

const span = (lengths: number[]) => (Math.min(...lengths) === Math.max(...lengths) ? `${lengths[0]} mm` : `${Math.min(...lengths)} – ${Math.max(...lengths)} mm`);

/** Step 1: everything that is bought, by the robot's standard groups, and the wire as a cut list — to print, or as PDF and CSV. */
export function BuySheet({ plan, status, folder }: SheetProps) {
  const groups = [...new Set(plan.buy.map((l) => l.group))];
  const empty = !plan.buy.length && !plan.wires.length;
  return (
    <>
      <SheetHead step="buy" icon={ShoppingCart} title="Buy the standard parts" lead="First, what is bought: everything standard, by the robot's groups, with the wire as a cut list." status={status}>
        <button className="btn ghost" disabled={empty} title="Print the list — the print dialog can also save it as a PDF" onClick={() => printHtml(shoppingHtml(plan, new Date().toISOString().slice(0, 10)))}>
          <Printer size={14} /> Print
        </button>
        {!empty && <ExportButton folder={folder} steps={['buy']} label="Export PDF and CSV" />}
      </SheetHead>
      <div className="bd-body workspace-dock-scroll">
        {empty && <p className="bd-none">Nothing is bought yet: standard parts added to the robot appear here.</p>}
        {groups.map((g) => (
          <BuyGroup key={g} group={g} lines={plan.buy.filter((l) => l.group === g)} />
        ))}
        {plan.wires.length > 0 && (
          <section className="bd-shop" id="bd-buy-wires">
            <SectionHead folder={<GroupIcon group="wiring" />} title="Wires — cut list" line="Every wire cut to its length, by kind" count={plan.wires.reduce((n, w) => n + w.lengths_mm.length, 0)} unit="pieces" sub={`${(plan.wires.reduce((n, w) => n + w.total_mm, 0) / 1000).toFixed(2)} m in all`} />
            <table className="bd-table">
              <Columns />
              <thead>
                <tr>
                  <th className="num">Pcs</th>
                  <th>Wire</th>
                  <th>Lengths</th>
                  <th className="num">In all</th>
                </tr>
              </thead>
              <tbody>
                {plan.wires.map((w) => (
                  <tr key={w.moduleId}>
                    <td className="num bd-q">{w.lengths_mm.length}</td>
                    <td>
                      <PartName moduleId={w.moduleId} name={w.name} refs={refRanges(w.refs, 30)} />
                    </td>
                    <td>{span(w.lengths_mm)}</td>
                    <td className="num">{(w.total_mm / 1000).toFixed(2)} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        {!empty && (
          <p className="bd-note">
            Prices and shops are not in the catalogue yet, so the list says <b>what</b> to buy and how many — not where. The CSV has every designator and each wire's cut lengths; the PDF has a box to tick on every line.
          </p>
        )}
      </div>
    </>
  );
}

/** The same column widths in every group, so the lists line up. */
const Columns = () => (
  <colgroup>
    <col style={{ width: 50 }} />
    <col style={{ width: '44%' }} />
    <col style={{ width: '24%' }} />
    <col />
  </colgroup>
);

/** A bought part as it is recognised: its picture beside its name, small enough that the row stays a row. */
function PartName({ moduleId, name, refs }: { moduleId: string; name: string; refs?: string }) {
  const def = useLookup()(moduleId);
  const Icon = def ? CATEGORY_ICON[def.category] : undefined;
  return (
    <span className="bd-part">
      <PartThumb def={def} size={34} fallback={Icon && <Icon size={15} />} />
      <span className="bd-part-text">
        <b>{name}</b>
        {refs && <span className="bd-refs">{refs}</span>}
      </span>
    </span>
  );
}

function BuyGroup({ group, lines }: { group: PartGroup; lines: BuyLine[] }) {
  return (
    <section className="bd-shop" id={`bd-buy-${group}`}>
      <SectionHead folder={<GroupIcon group={group} />} title={GROUP_INFO[group].label} line={GROUP_INFO[group].what} count={lines.reduce((n, l) => n + l.quantity, 0)} unit="pieces" sub={`${lines.length} ${lines.length === 1 ? 'kind' : 'kinds'}`} />
      <table className="bd-table">
        <Columns />
        <thead>
          <tr>
            <th className="num">Qty</th>
            <th>Part</th>
            <th>Maker · standard</th>
            <th>Where it goes</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.moduleId}>
              <td className="num bd-q">{l.quantity}</td>
              <td>
                <PartName moduleId={l.moduleId} name={l.name} />
              </td>
              <td className="bd-how">{[l.manufacturer, l.standard].filter(Boolean).join(' · ') || '—'}</td>
              <td className="mono bd-where">{refRanges(l.refs, 30)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
