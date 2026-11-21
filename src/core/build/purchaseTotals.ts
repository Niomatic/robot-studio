import type { PurchaseEstimate } from '../purchases';
import type { BuildPlan } from './plan';

export type ExchangeRates = Readonly<Record<string, { rate: number; date: string }>>;
type CurrencyTotal = { currency: string; amount: number | null };

/** Pending wire cuts have zero length. Count the known metres and flag the incomplete rows. */
export function purchaseTotals({ buy, wires }: Pick<BuildPlan, 'buy' | 'wires'>) {
  const byCurrency = new Map<string, number>();
  let unpriced = 0;
  let pendingWireKinds = 0;

  const add = (estimate: PurchaseEstimate | undefined, quantity: number) => {
    if (!estimate) {
      unpriced++;
      return;
    }
    if (quantity <= 0) return;
    const { currency, amount } = estimate;
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + quantity * amount);
  };

  for (const line of buy) add(line.purchase?.estimate, line.quantity);
  for (const wire of wires) {
    if (wire.lengths_mm.some((length) => length <= 0)) pendingWireKinds++;
    add(wire.purchase?.estimate, wire.total_mm / 1000);
  }

  const totals = [...byCurrency.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount: Number.isFinite(amount) ? amount : null }));
  return { totals, unpriced, totalLines: buy.length + wires.length, pendingWireKinds };
}

/** Rates are quoted against EUR. A project can have prices in several source currencies. */
export function convertPurchaseTotal(totals: readonly CurrencyTotal[], currency: string, rates: ExchangeRates = {}) {
  const lookup = (code: string) => code === 'EUR' ? { rate: 1, date: '' } : rates[code];
  const target = lookup(currency);
  const missing = new Set<string>();
  const dates = new Set<string>();
  let amount = 0;

  for (const total of totals) {
    if (total.amount === null) return { status: 'out-of-range' } as const;
    if (total.currency === currency || total.amount === 0) {
      amount += total.amount;
      continue;
    }
    const source = lookup(total.currency);
    if (!source) missing.add(total.currency);
    if (!target) missing.add(currency);
    if (!source || !target) continue;
    amount += total.amount * (target.rate / source.rate);
    if (source.date) dates.add(source.date);
    if (target.date) dates.add(target.date);
  }

  if (missing.size) return { status: 'missing', currencies: [...missing].sort() } as const;
  if (!Number.isFinite(amount)) return { status: 'out-of-range' } as const;
  return { status: 'ready', amount, dates: [...dates].sort() } as const;
}
