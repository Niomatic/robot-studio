import { Library, Package, PencilRuler } from 'lucide-react';
import { FAMILIES, type FamilyId, type StdFamily } from '@core/library/electrical';
import { turnedGraphic } from '@core/symbols';
import { SymbolDrawing } from '@/features/wiring/SymbolGraphic';
import { Tabs } from '@/ui/Tabs';

/** Where a board component comes from: a family of the standard library, the catalogue (brief 140), KiCad's libraries (brief 166, S3d), or defined here from nothing (S3e). */
export type ComponentSource = FamilyId | 'catalogue' | 'kicad' | 'new';

/** A family's symbol laid flat, its strokes thickened to read at the size of an icon. */
function FamilySymbol({ family }: { family: StdFamily }) {
  const graphic = turnedGraphic(family.technologies[0].symbol, 90);
  return (
    <svg width={24} height={14} viewBox={`2 ${graphic.height / 2 - 13} ${graphic.width - 4} 26`} aria-hidden="true">
      <SymbolDrawing primitives={graphic.primitives.map((shape) => ({ ...shape, strokeWidth: shape.strokeWidth * 1.7 }))} />
    </svg>
  );
}

/** The families and the catalogue as one row of the app's tabs: the first choice of a board component. */
export function ComponentTabs({ source, onPick }: { source: ComponentSource; onPick(source: ComponentSource): void }) {
  return (
    <Tabs<ComponentSource>
      label="Where the component comes from"
      tab={source}
      onPick={onPick}
      tabs={[
        ...FAMILIES.map((family) => ({ id: family.family, label: family.plural, icon: <FamilySymbol family={family} />, title: `Standard ${family.plural.toLowerCase()} from the library: the kind, the package and the value` })),
        { id: 'catalogue', label: 'Catalogue', icon: <Package size={15} />, title: 'Connectors and every other part of the catalogue', end: true },
        { id: 'kicad', label: 'KiCad', icon: <Library size={15} />, title: 'Any symbol of KiCad’s own libraries — chips, regulators, interfaces, sensors — with its footprint', end: true },
        { id: 'new', label: 'New', icon: <PencilRuler size={15} />, title: 'A component no library holds: its pins by number, and a footprint of KiCad’s', end: true },
      ]}
    />
  );
}
