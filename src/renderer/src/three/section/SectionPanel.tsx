import { ArrowLeftRight, Layers2, Move3d, Plus, Rotate3d, RotateCcw, ScanFace, Trash2, X } from 'lucide-react';
import type { SectionPlane } from '@core/view/section';
import { NumberField } from '@/ui/NumberField';
import './section.css';

const PRESETS = [
  { axis: 'x', name: 'Right' },
  { axis: 'y', name: 'Front' },
  { axis: 'z', name: 'Top' },
] as const;

interface SectionPanelProps {
  planes: readonly SectionPlane[];
  activeIndex: number;
  offsetRange: readonly [number, number];
  offsetMethod: 'section' | 'preset';
  mode: 'planar' | 'corner';
  showCap: boolean;
  showPlane: boolean;
  manipulation: 'translate' | 'rotate';
  pickingFace?: boolean;
  onSelect(index: number): void;
  onAdd(): void;
  onRemove(index: number): void;
  onChange(patch: Partial<SectionPlane>): void;
  onSweep(offset: number): void;
  onSweepEnd(): void;
  onOffsetMethodChange(method: 'section' | 'preset'): void;
  onModeChange(mode: 'planar' | 'corner'): void;
  onShowCapChange(show: boolean): void;
  onShowPlaneChange(show: boolean): void;
  onManipulationChange(mode: 'translate' | 'rotate'): void;
  onUseFace?(): void;
  onLook(): void;
  onReset(): void;
  onClose(): void;
}

const rounded = (value: number) => Math.round(value * 1000) / 1000;

export function SectionPanel({ planes, activeIndex, offsetRange, offsetMethod, mode, showCap, showPlane, manipulation, pickingFace, onSelect, onAdd, onRemove, onChange, onSweep, onSweepEnd, onOffsetMethodChange, onModeChange, onShowCapChange, onShowPlaneChange, onManipulationChange, onUseFace, onLook, onReset, onClose }: SectionPanelProps) {
  const plane = planes[activeIndex];
  if (!plane) return null;
  const [min, max] = offsetRange;

  return (
    <aside className="section-panel float" aria-label="Section view">
      <header className="section-panel-head">
        <Layers2 size={16} /> <strong>Section view</strong>
        <button type="button" className="icon-btn sm" title="Reset section view" aria-label="Reset section view" onClick={onReset}><RotateCcw size={14} /></button>
        <button type="button" className="icon-btn sm" title="Close section view" aria-label="Close section view" onClick={onClose}><X size={15} /></button>
      </header>
      <div className="section-panel-content">
        <div className="section-panel-row">
          <div className="seg section-plane-tabs" role="group" aria-label="Section planes">
            {planes.map((_, index) => (
              <button type="button" key={index} className={index === activeIndex ? 'on' : ''} aria-pressed={index === activeIndex} onClick={() => onSelect(index)}>Plane {index + 1}</button>
            ))}
          </div>
          {planes.length < PRESETS.length && <button type="button" className="icon-btn sm" title="Add section plane" aria-label="Add section plane" onClick={onAdd}><Plus size={15} /></button>}
          {planes.length > 1 && <button type="button" className="icon-btn sm" title="Remove active plane" aria-label="Remove active plane" onClick={() => onRemove(activeIndex)}><Trash2 size={14} /></button>}
        </div>
        {planes.length > 1 && (
          <label className="section-panel-row section-panel-select">
            <span>Cut method</span>
            <select className="input" value={mode} onChange={(event) => onModeChange(event.currentTarget.value === 'corner' ? 'corner' : 'planar')}>
              <option value="planar">Keep all retained sides</option>
              <option value="corner">Remove shared corner</option>
            </select>
          </label>
        )}
        <div className="section-panel-block">
          <div className="section-panel-row section-panel-reference">
            <span>Reference plane</span>
            {(onUseFace || plane.reference) && (
              <button type="button" className={`btn sm${pickingFace || plane.reference ? ' section-face-active' : ''}`} title={pickingFace ? 'Click a flat face in the model' : 'Use a flat model face as the reference plane'} disabled={!onUseFace} aria-pressed={!!(pickingFace || plane.reference)} onClick={onUseFace}>
                {pickingFace ? 'Select a flat face…' : plane.reference ? 'Picked face' : 'Use face'}
              </button>
            )}
          </div>
          <div className="seg section-plane-presets" role="group" aria-label="Reference plane presets">
            {PRESETS.map(({ axis, name }) => {
              const selected = plane.axis === axis && !plane.reference;
              return <button type="button" key={axis} className={selected ? 'on' : ''} aria-pressed={selected} onClick={() => onChange({ axis, reference: undefined, rotation: [0, 0, 0] })}><b>{axis.toUpperCase()}</b> {name}</button>;
            })}
          </div>
        </div>
        <div className="section-panel-block">
          <div className="section-panel-row section-panel-reference">
            <span>Offset</span>
            <label className="section-panel-unit">
              <NumberField value={rounded(plane.offset)} step={0.1} title="Section offset in millimetres" onCommit={(offset) => onChange({ offset })} />
              <span>mm</span>
            </label>
          </div>
          <input className="section-offset-slider" type="range" aria-label="Sweep section plane" min={min} max={max} step="any"
            value={Math.max(min, Math.min(max, plane.offset))} onChange={(event) => onSweep(rounded(event.currentTarget.valueAsNumber))}
            onPointerUp={onSweepEnd} onPointerCancel={onSweepEnd} onLostPointerCapture={onSweepEnd} onKeyUp={onSweepEnd} onBlur={onSweepEnd} />
          <label className="section-panel-row section-panel-select">
            <span>Offset along</span>
            <select className="input" value={offsetMethod} onChange={(event) => onOffsetMethodChange(event.currentTarget.value === 'preset' ? 'preset' : 'section')}>
              <option value="section">Section normal</option>
              <option value="preset">Reference normal</option>
            </select>
          </label>
        </div>
        <div className="section-panel-block" role="group" aria-label="Section rotation">
          <span>Rotation <span className="muted">(°)</span></span>
          <div className="section-rotation">
            {PRESETS.map(({ axis }, index) => (
              <label key={axis} className="section-panel-axis">
                <span>{axis.toUpperCase()}</span>
                <NumberField value={rounded(plane.rotation[index])} title={`Rotate about ${axis.toUpperCase()}, in degrees`} onCommit={(angle) => {
                  const rotation: SectionPlane['rotation'] = [...plane.rotation];
                  rotation[index] = angle;
                  onChange({ rotation });
                }} />
              </label>
            ))}
          </div>
        </div>
        <div className="section-panel-row section-panel-display">
          <label><input type="checkbox" checked={showCap} onChange={(event) => onShowCapChange(event.currentTarget.checked)} /> Cut surfaces</label>
          <label><input type="checkbox" checked={showPlane} onChange={(event) => onShowPlaneChange(event.currentTarget.checked)} /> Plane guide</label>
        </div>
        {showPlane && (
          <div className="seg section-plane-presets" role="group" aria-label="Plane guide handle">
            <button type="button" className={manipulation === 'translate' ? 'on' : ''} aria-pressed={manipulation === 'translate'} onClick={() => onManipulationChange('translate')}><Move3d size={14} /> Move</button>
            <button type="button" className={manipulation === 'rotate' ? 'on' : ''} aria-pressed={manipulation === 'rotate'} onClick={() => onManipulationChange('rotate')}><Rotate3d size={14} /> Rotate</button>
          </div>
        )}
      </div>
      <footer className="section-panel-foot">
        <button type="button" className={`btn${plane.flipped ? ' section-face-active' : ''}`} aria-pressed={plane.flipped} title="Reverse the direction of the cut" onClick={() => onChange({ flipped: !plane.flipped })}><ArrowLeftRight size={14} /> Flip cut</button>
        <button type="button" className="btn" title="Look straight at the active section plane" onClick={onLook}><ScanFace size={14} /> Normal to</button>
      </footer>
    </aside>
  );
}
