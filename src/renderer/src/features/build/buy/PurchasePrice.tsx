import { ArrowUpRight } from 'lucide-react';
import type { BuyLine } from '@core/build';

export type Purchase = NonNullable<BuyLine['purchase']>;
export type PriceUnit = 'each' | 'per metre';

export function priceFormatter(amount: number, currency: string, display: 'unit' | 'total' = 'unit'): Intl.NumberFormat {
  const notation = amount >= 1e12 || (amount > 0 && amount < 1e-4) ? 'scientific' : 'standard';
  return new Intl.NumberFormat('en', {
    style: 'currency', currency, currencyDisplay: 'code', notation, maximumFractionDigits: display === 'unit' ? 4 : undefined,
  });
}

const formatPrice = (amount: number, currency: string) => priceFormatter(amount, currency).format(amount);

export function PurchasePrice({ purchase, unit }: { purchase?: Purchase; unit: PriceUnit }) {
  const estimate = purchase?.estimate;
  if (!estimate) return null;
  return <span className="buy-price" title={`Estimated price ${unit}`}>≈ {formatPrice(estimate.amount, estimate.currency)} <small>{unit}</small></span>;
}

export function PurchaseEstimateDetails({ purchase, quantity, unit }: { purchase?: Purchase; quantity?: number; unit: PriceUnit }) {
  const estimate = purchase?.estimate;
  if (!estimate) return null;
  const total = quantity !== undefined && quantity > 0 && quantity !== 1 ? quantity * estimate.amount : undefined;
  const date = estimate.checkedAt && new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(estimate.checkedAt));
  return (
    <section className="buy-price-details" aria-label="Price estimate">
      <dl>
        <div><dt>{unit === 'each' ? 'Estimated unit price' : 'Estimate per metre'}</dt><dd>≈ {formatPrice(estimate.amount, estimate.currency)}</dd></div>
        {total !== undefined && Number.isFinite(total) && <div><dt>Estimated total</dt><dd>≈ {formatPrice(total, estimate.currency)}</dd></div>}
      </dl>
      <div className="buy-price-source">
        <a className="buy-source-link" href={estimate.sourceUrl} target="_blank" rel="noopener noreferrer">
          Price source <ArrowUpRight size={12} aria-hidden="true" />
        </a>
        {date && <span>Checked <time dateTime={estimate.checkedAt}>{date}</time></span>}
      </div>
    </section>
  );
}
