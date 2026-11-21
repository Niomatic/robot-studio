import { ScissorsLineDashed } from 'lucide-react';
import type { Bounds } from '@core/types';
import { sectionFrame } from '@core/view/section';
import { SectionPanel } from './SectionPanel';
import type { SectionControls } from './useSectionView';

export function SectionButton({ section, className, disabled }: { section: SectionControls; className?: string; disabled?: boolean }) {
  const active = section.settings.enabled;
  return <button type="button" className={className} aria-pressed={active} disabled={disabled} title="Inspect a cross-section of the model" onClick={section.toggle}>
    <ScissorsLineDashed size={15} /> Section
  </button>;
}

export function SectionTools({ section, bounds, onUseFace, pickingFace }: {
  section: SectionControls; bounds: Bounds; onUseFace?(): void; pickingFace?: boolean;
}) {
  const settings = section.settings;
  if (!settings.enabled) return null;
  const frame = sectionFrame(settings.planes[settings.activeIndex], bounds, settings.offsetMethod);
  return <SectionPanel
    planes={settings.planes} activeIndex={settings.activeIndex} offsetRange={frame.offsetRange}
    showCap={settings.showCap} showPlane={settings.showPlane} offsetMethod={settings.offsetMethod}
    mode={settings.mode} manipulation={section.manipulation} pickingFace={pickingFace}
    onSelect={(activeIndex) => section.change({ activeIndex })} onAdd={section.add} onRemove={section.remove}
    onChange={section.edit} onSweep={(offset) => section.move({ offset })} onSweepEnd={section.endMove}
    onShowCapChange={(showCap) => section.change({ showCap })}
    onShowPlaneChange={(showPlane) => section.change({ showPlane })}
    onOffsetMethodChange={(offsetMethod) => section.change({ offsetMethod })}
    onModeChange={(mode) => section.change({ mode })}
    onManipulationChange={section.setManipulation} onUseFace={onUseFace}
    onLook={section.lookAt} onReset={section.reset} onClose={section.toggle}
  />;
}
