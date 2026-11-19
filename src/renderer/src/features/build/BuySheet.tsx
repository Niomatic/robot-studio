import { Printer, ShoppingCart } from 'lucide-react';
import { refRanges, shoppingHtml, type BuyLine } from '@core/build';
import { GROUP_INFO } from '@core/groups';
import type { PartGroup } from '@core/types';
import { GroupIcon } from '@/ui/GroupIcon';
import { Block, ExportButton, SheetHead, type SheetProps } from './SheetHead';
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
      <div className="bd-body">
        {empty && <p className="bd-none">Nothing is bought yet: standard parts added to the robot appear here.</p>}
        {groups.map((g) => (
          <BuyGroup key={g} group={g} lines={plan.buy.filter((l) => l.group === g)} />
        ))}
        {plan.wires.length > 0 && (
          <Block id="buy-wires" title={<GroupTitle group="wiring" text="Wires — cut list" />} sub={`${plan.wires.reduce((n, w) => n + w.lengths_mm.length, 0)} pieces · ${(plan.wires.reduce((n, w) => n + w.total_mm, 0) / 1000).toFixed(2)} m`}>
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
                    <td className="bd-strong">
                      {w.name}
                      <span className="bd-refs">{refRanges(w.refs, 30)}</span>
                    </td>
                    <td>{span(w.lengths_mm)}</td>
                    <td className="num">{(w.total_mm / 1000).toFixed(2)} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Block>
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

function GroupTitle({ group, text }: { group: PartGroup; text: string }) {
  return (
    <span className="bd-group-title">
      <GroupIcon group={group} size={14} />
      {text}
    </span>
  );
}

function BuyGroup({ group, lines }: { group: PartGroup; lines: BuyLine[] }) {
  return (
    <Block id={`buy-${group}`} title={<GroupTitle group={group} text={GROUP_INFO[group].label} />} sub={`${lines.reduce((n, l) => n + l.quantity, 0)} pieces`}>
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
              <td className="bd-strong">{l.name}</td>
              <td className="bd-how">{[l.manufacturer, l.standard].filter(Boolean).join(' · ') || '—'}</td>
              <td className="mono bd-where">{refRanges(l.refs, 30)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Block>
  );
}
