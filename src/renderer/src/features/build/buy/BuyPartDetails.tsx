import { Crosshair } from 'lucide-react';
import type { ReactNode } from 'react';
import { refRanges, type BuyLine } from '@core/build';
import { showPartsInRobot } from '@/features/robot/fromParts';
import { useLookup } from '@/state/store';
import './buyPartDetails.css';

export function BuyPartDetails({ line, purchase }: { line: BuyLine; purchase?: ReactNode }) {
  const def = useLookup()(line.moduleId);
  const mpn = def?.specs.manufacturer_part ?? def?.specs.mpn;
  const facts = [
    { label: 'Manufacturer', value: line.manufacturer },
    { label: 'Part number', value: mpn },
    { label: 'Standard', value: line.standard },
  ].filter(({ value }) => value !== undefined && value !== '');

  return (
    <div className="buy-part-details">
      {(def?.description || facts.length > 0) && (
        <div className="buy-details-identity">
          {def?.description && <p dir="auto">{def.description}</p>}
          {facts.length > 0 && (
            <dl className="buy-details-facts">
              {facts.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
        </div>
      )}
      {line.refs.length > 0 && (
        <section className="buy-details-usage" aria-label="In this robot">
          <div>
            <span className="buy-details-label">In this robot</span>
            <p className="buy-details-refs mono">{refRanges(line.refs, Infinity)}</p>
          </div>
          <button type="button" className="btn sm ghost" onClick={() => showPartsInRobot(line.refs)}>
            <Crosshair size={14} aria-hidden="true" /> Show in Robot
          </button>
        </section>
      )}
      {purchase && <div className="buy-details-purchase">{purchase}</div>}
    </div>
  );
}
