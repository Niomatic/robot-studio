import { ChevronDown, Magnet } from 'lucide-react';
import { create } from 'zustand';
import type { DimensionSnap } from './dimensionSnap';

const useSnap = create<{ value: DimensionSnap }>(() => ({ value: 'auto' }));
export const useDimensionSnap = () => useSnap((s) => s.value);

/** One precision setting follows the designer from the sketch plane into the solid tools. */
export function DimensionSnapControl({ step }: { step?: number }) {
  const value = useDimensionSnap();
  const display = value === 'auto' ? (step ? `Auto · ${step} mm` : 'Auto') : value ? `${value} mm` : 'Off';
  return <label className="cad-snap-control" title="Snap dragged dimensions to a millimetre increment. Auto follows the view scale.">
    <Magnet size={13} /><span>Snap {display}</span><ChevronDown size={11} />
    <select aria-label="Dimension snap" value={value || 'off'} onChange={(e) => {
      const chosen = e.target.value;
      useSnap.setState({ value: chosen === 'auto' ? 'auto' : chosen === 'off' ? 0 : Number(chosen) });
    }}>
      <option value="auto">Auto (view scale)</option>
      {[.01, .1, .5, 1, 5].map((n) => <option key={n} value={n}>{n} mm</option>)}
      <option value="off">Off</option>
    </select>
  </label>;
}
