import { Printer, ShoppingCart } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { refRanges, shoppingHtml, type BuyLine, type WireCut } from '@core/build';
import { GROUP_INFO } from '@core/groups';
import type { PartGroup } from '@core/types';
import { GroupIcon } from '@/ui/GroupIcon';
import { BuyCostSummary } from './buy/BuyCostSummary';
import { BuyExportButton } from './buy/BuyExportButton';
import { BuyPartDetails } from './buy/BuyPartDetails';
import { BuyRow } from './buy/BuyRow';
import { PurchaseEstimateDetails } from './buy/PurchasePrice';
import { WireCutDetails } from './buy/WireCutDetails';
import { SheetHead, type SheetProps } from './SheetHead';
import { printHtml } from './useBuild';
import './buy/buy.css';

export function BuySheet({ plan, status, folder }: SheetProps) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = [...new Set(plan.buy.map((line) => line.group))];
  const cutCount = plan.wires.reduce((count, wire) => count + wire.lengths_mm.length, 0);
  const totalWire = plan.wires.reduce((sum, wire) => sum + wire.total_mm, 0);
  const empty = !plan.buy.length && !plan.wires.length;
  const toggle = (id: string) => setOpen((current) => current === id ? null : id);
  return (
    <>
      <SheetHead step="buy" icon={ShoppingCart} title="Buy the standard parts" lead="Parts and wire lengths for your robot." status={status}>
        {!empty && (
          <>
            <button type="button" className="btn ghost" title="Print the shopping list" onClick={() => printHtml(shoppingHtml(plan, new Date().toISOString().slice(0, 10)))}>
              <Printer size={14} /> Print
            </button>
            <BuyExportButton folder={folder} plan={plan} />
          </>
        )}
      </SheetHead>
      <div className="bd-body buy-body workspace-dock-scroll">
        <div className="buy-content">
          {empty && <p className="bd-none">Standard parts and wires appear here as you add them to the robot.</p>}
          {groups.map((group) => {
            const lines = plan.buy.filter((line) => line.group === group);
            const pieces = lines.reduce((count, line) => count + line.quantity, 0);
            return (
              <BuyGroup key={group} id={`bd-buy-${group}`} group={group} title={GROUP_INFO[group].label}
                subtitle={`${pieces} ${pieces === 1 ? 'piece' : 'pieces'} · ${lines.length} ${lines.length === 1 ? 'kind' : 'kinds'}`}>
                {lines.map((line) => {
                  const id = `part:${line.moduleId}`;
                  return <PartRow key={id} line={line} open={open === id} toggle={() => toggle(id)} />;
                })}
              </BuyGroup>
            );
          })}
          {plan.wires.length > 0 && (
            <BuyGroup id="bd-buy-wires" group="wiring" title="Wires — cut list"
              subtitle={[`${cutCount} ${cutCount === 1 ? 'cut' : 'cuts'}`, wireSummary(totalWire, plan.wires.some(hasPendingCut))].filter(Boolean).join(' · ')}>
              {plan.wires.map((wire) => {
                const id = `wire:${wire.moduleId}`;
                return <WireRow key={id} wire={wire} open={open === id} toggle={() => toggle(id)} />;
              })}
            </BuyGroup>
          )}
          {!empty && <BuyCostSummary plan={plan} />}
        </div>
      </div>
    </>
  );
}

function BuyGroup({ id, group, title, subtitle, children }: {
  id: string; group: PartGroup; title: string; subtitle: string; children: ReactNode;
}) {
  return (
    <section className="buy-group" id={id} aria-labelledby={`${id}-title`}>
      <header className="buy-group-head">
        <span className="buy-group-icon"><GroupIcon group={group} size={18} /></span>
        <div><h2 id={`${id}-title`}>{title}</h2><p>{subtitle}</p></div>
      </header>
      <div className="buy-list">{children}</div>
    </section>
  );
}

function PartRow({ line, open, toggle }: { line: BuyLine; open: boolean; toggle(): void }) {
  const summary = [line.manufacturer, line.standard].filter(Boolean).join(' · ') || refRanges(line.refs, 40);
  return (
    <BuyRow moduleId={line.moduleId} name={line.name} summary={summary} quantity={line.quantity} purchase={line.purchase} unit="each" open={open} toggle={toggle}>
      <BuyPartDetails line={line} purchase={line.purchase?.estimate
        ? <PurchaseEstimateDetails purchase={line.purchase} quantity={line.quantity} unit="each" /> : undefined} />
    </BuyRow>
  );
}

const hasPendingCut = (wire: WireCut) => wire.lengths_mm.some((length) => length <= 0);
const metres = (mm: number) => (mm / 1000).toFixed(2);
const wireSummary = (total: number, pending: boolean) => [
  total > 0 && `${metres(total)} m ${pending ? 'specified' : 'total'}`,
  pending && 'Lengths to confirm',
].filter(Boolean).join(' · ');

function WireRow({ wire, open, toggle }: { wire: WireCut; open: boolean; toggle(): void }) {
  const pending = hasPendingCut(wire);
  const summary = wireSummary(wire.total_mm, pending);
  return (
    <BuyRow moduleId={wire.moduleId} name={wire.name} summary={summary} quantity={wire.lengths_mm.length} purchase={wire.purchase} unit="per metre" open={open} toggle={toggle}>
      <WireCutDetails wire={wire} />
      <PurchaseEstimateDetails purchase={wire.purchase} quantity={pending ? undefined : wire.total_mm / 1000} unit="per metre" />
    </BuyRow>
  );
}
