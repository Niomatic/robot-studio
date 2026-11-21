import { HOLE_STANDARDS, holePresetSizes, resolveHolePreset, type ClearanceFit, type StandardHoleKind } from '@core/holeStandards';
import { Choice, Dimension } from '../FeatureInputs';
import { CustomHoleDimensions, HoleEndCondition, threadInfo, withHoleKind } from '../HoleEditor';
import { applyHolePreset, changePresetKind } from './presets';
import type { HoleFeature, ShaftThread } from './types';

const TYPES = { drilled: 'Drilled hole', clearance: 'Clearance hole', counterbore: 'Counterbore', countersink: 'Countersink', tapped: 'Tapped hole' } as const;
const FIT: Record<ClearanceFit, string> = { fine: 'Fine', medium: 'Medium', coarse: 'Coarse' };
const CUSTOM = 'custom';

function SizeField({ sizes, current, custom, onChange }: {
  sizes: string[]; current: string; custom?: boolean; onChange(size: string): void;
}) {
  const coarse = sizes.filter((size) => !size.includes('x'));
  const fine = sizes.filter((size) => size.includes('x'));
  return <label className="cad-dimension"><span>Screw size</span><select className="input" value={current} onChange={(e) => onChange(e.target.value)}>
    {fine.length ? <>
      <optgroup label="Coarse pitch">{coarse.map((size) => <option key={size}>{size}</option>)}</optgroup>
      <optgroup label="Fine pitch">{fine.map((size) => <option key={size}>{size}</option>)}</optgroup>
    </> : sizes.map((size) => <option key={size}>{size}</option>)}
    {!sizes.includes(current) && current !== CUSTOM && <option>{current}</option>}
    {custom && <option value={CUSTOM}>Custom dimensions</option>}
  </select></label>;
}

export function HoleSpecification({ value, onChange }: { value: HoleFeature; onChange(value: HoleFeature): void }) {
  const { preset, profile } = value;
  const kind = preset?.kind ?? profile?.type ?? 'drilled';
  return <>
    <label className="cad-dimension"><span>Hole type</span><select className="input" value={kind} onChange={(e) => {
      const type = e.target.value as StandardHoleKind | 'drilled';
      onChange(type === 'drilled' ? withHoleKind(value, 'Drilled') : changePresetKind(value, type));
    }}>{Object.entries(TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    {kind !== 'drilled' && <SizeField sizes={holePresetSizes(kind)} current={preset?.size ?? CUSTOM} custom onChange={(size) => {
      if (size === CUSTOM) onChange({ ...value, preset: undefined });
      else onChange(applyHolePreset(value, { kind, size, ...(kind === 'clearance' ? { fit: preset?.fit ?? 'medium' } : {}) }));
    }} />}
    {preset?.kind === 'clearance' && <label className="cad-dimension"><span>Clearance fit</span><select className="input" value={preset.fit ?? 'medium'} onChange={(e) => onChange(applyHolePreset(value, { ...preset, fit: e.target.value as ClearanceFit }))}>
      {Object.entries(FIT).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>}
    {!preset && <CustomHoleDimensions value={value} onChange={onChange} />}
    <HoleEndCondition value={value} onChange={onChange} />
    {profile?.type === 'tapped' && <label className="cad-dimension"><span>Thread geometry</span><select className="input" value={profile.representation ?? 'nominal'} onChange={(e) => {
      onChange({ ...value, profile: { ...profile, representation: e.target.value === 'modeled' ? 'modeled' : 'tap-drill' } });
    }}>
      {!profile.representation && <option value="nominal">Nominal bore (legacy)</option>}
      <option value="tap-drill">Tap-drill bore</option><option value="modeled">Modeled helix</option>
    </select></label>}
    {profile?.type === 'tapped' && profile.representation === 'modeled' && <p className="cad-note">Single-start, right-hand basic metric profile.</p>}
    {preset && <details className="wizard-standard-note"><summary>Standard details</summary>
      <p>{HOLE_STANDARDS[preset.kind].table}</p><p>{resolveHolePreset(preset).note}</p>
    </details>}
  </>;
}

export function ThreadSpecification({ value, onChange }: { value: ShaftThread; onChange(value: ShaftThread): void }) {
  const info = threadInfo(value.thread);
  return <>
    <SizeField sizes={holePresetSizes('tapped')} current={value.thread} onChange={(thread) => onChange({ ...value, thread })} />
    <Dimension label="Thread length" value={value.length} min={0.001} onChange={(length) => onChange({ ...value, length })} />
    <Choice label="Thread geometry" value={value.representation === 'modeled' ? 'Modeled helix' : 'Drawing callout'} options={['Drawing callout', 'Modeled helix']} onChange={(v) =>
      onChange({ ...value, representation: v === 'Modeled helix' ? 'modeled' : 'cosmetic' })} />
    {info && <p className="cad-note">{`Position the thread at the end of a Ø${info.nominal} mm cylindrical shaft.`}</p>}
    <details className="wizard-standard-note"><summary>Thread details</summary>
      <p>{value.representation === 'modeled' ? 'Cuts a single-start, right-hand basic metric profile into the shaft.' : 'Adds the thread designation and length to the drawing. The shaft retains its nominal diameter.'}</p>
    </details>
  </>;
}
