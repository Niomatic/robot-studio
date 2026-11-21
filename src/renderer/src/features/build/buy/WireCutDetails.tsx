import { Crosshair } from 'lucide-react';
import type { WireCut } from '@core/build';
import { showPartsInRobot } from '@/features/robot/fromParts';

export function WireCutDetails({ wire }: { wire: WireCut }) {
  return (
    <section className="buy-cut-details" aria-label="Wire cut lengths">
      <header>
        <strong>Cut lengths</strong>
        <button type="button" className="btn sm ghost" onClick={() => showPartsInRobot(wire.refs)}>
          <Crosshair size={14} aria-hidden="true" /> Show in Robot
        </button>
      </header>
      <dl className="buy-cut-list">
        {wire.refs.map((ref, index) => {
          const length = wire.lengths_mm[index];
          return (
            <div key={ref}>
              <dt className="mono">{ref}</dt>
              <dd className={length > 0 ? undefined : 'pending'}>{length > 0 ? `${length} mm` : 'Length pending'}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
