import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useLookup } from '@/state/store';
import { CATEGORY_ICON } from '@/ui/CategoryIcon';
import { PartThumb } from '@/ui/PartThumb';
import { PurchasePrice, type PriceUnit, type Purchase } from './PurchasePrice';

interface Props {
  name: string;
  moduleId: string;
  summary?: string;
  quantity: number;
  purchase?: Purchase;
  unit: PriceUnit;
  open: boolean;
  toggle(): void;
  children: ReactNode;
}

export function BuyRow({ name, moduleId, summary, quantity, purchase, unit, open, toggle, children }: Props) {
  const detailId = useId();
  const def = useLookup()(moduleId);
  const Icon = def ? CATEGORY_ICON[def.category] : undefined;
  return (
    <article className={`buy-item${open ? ' open' : ''}`}>
      <div className="buy-row">
        <button type="button" className="buy-item-toggle" aria-expanded={open} aria-controls={detailId} onClick={toggle}
          title={open ? 'Hide part details' : 'Show part details'}>
          <span className="buy-quantity" aria-label={`Quantity ${quantity}`}>×{quantity}</span>
          <PartThumb def={def} size={36} fallback={Icon && <Icon size={17} aria-hidden="true" />} />
          <span className="buy-item-name">
            <strong>{name}</strong>
            {summary && <span>{summary}</span>}
          </span>
          <PurchasePrice purchase={purchase} unit={unit} />
          <ChevronRight className="buy-chevron" size={15} aria-hidden="true" />
        </button>
        {purchase?.url && (
          <a className="btn sm buy-link" href={purchase.url} target="_blank" rel="noopener noreferrer" aria-label={`Buy ${name}`}>
            Buy <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        )}
      </div>
      <div id={detailId} className="buy-row-details" hidden={!open}>{open && children}</div>
    </article>
  );
}
