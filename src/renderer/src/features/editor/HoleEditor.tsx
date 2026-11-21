import { parseThread } from '@core/drawing/thread';
import { holeSeatDepth, type HoleFeature } from '@core/solid';
import type { Vec2 } from '@core/types';
import { Choice, Coordinates, Dimension } from './FeatureInputs';

const KINDS = ['Drilled', 'Counterbore', 'Countersink', 'Tapped'] as const;
export type HoleKind = typeof KINDS[number];
type Fields = { value: HoleFeature; onChange(value: HoleFeature): void };

export function holeKind(value: HoleFeature): HoleKind {
  const type = value.profile?.type;
  return type === 'tapped' ? 'Tapped' : type === 'counterbore' ? 'Counterbore' : type === 'countersink' ? 'Countersink' : 'Drilled';
}

export function withHoleKind(value: HoleFeature, kind: HoleKind): HoleFeature {
  const hole = { ...value, preset: undefined };
  const opening = hole.diameter + Math.min(Math.max(2, hole.diameter / 2), hole.depth ?? Infinity);
  if (kind === 'Counterbore') return { ...hole, profile: { type: 'counterbore', diameter: opening, depth: Math.min(2, (hole.depth ?? Infinity) / 2) } };
  if (kind === 'Countersink') return { ...hole, profile: { type: 'countersink', diameter: opening, angle: 90 } };
  if (kind === 'Tapped') return { ...hole, diameter: 3, profile: { type: 'tapped', thread: 'M3', representation: 'tap-drill' } };
  return { ...hole, profile: undefined };
}

export function threadInfo(text: string) {
  try { return parseThread(text); } catch { return null; }
}

export function CustomHoleDimensions({ value, onChange }: Fields) {
  const { profile } = value;
  if (profile?.type === 'tapped') return <label className="cad-dimension"><span>Metric thread</span>
    <input className="input" maxLength={40} value={profile.thread} placeholder="M3 or M8x1" onChange={(e) => {
      const thread = e.target.value;
      onChange({ ...value, diameter: threadInfo(thread)?.nominal ?? value.diameter, profile: { ...profile, thread } });
    }} /></label>;
  return <>
    <Dimension label="Bore diameter" value={value.diameter} min={0.001} onChange={(diameter) => onChange({ ...value, diameter })} />
    {profile && <>
      <Dimension label="Opening diameter" value={profile.diameter} min={0.001} onChange={(diameter) => onChange({ ...value, profile: { ...profile, diameter } })} />
      {profile.type === 'counterbore'
        ? <Dimension label="Recess depth" value={profile.depth} min={0.001} onChange={(depth) => onChange({ ...value, profile: { ...profile, depth } })} />
        : <Dimension label="Included angle" value={profile.angle} min={0.001} unit="°" onChange={(angle) => onChange({ ...value, profile: { ...profile, angle } })} />}
    </>}
  </>;
}

export function HoleEndCondition({ value, onChange }: Fields) {
  const profile = value.profile;
  const seat = profile && profile.type !== 'tapped' ? holeSeatDepth(value.diameter, profile) : 0;
  const threadDepth = profile?.type === 'tapped' ? profile.depth ?? 0 : 0;
  return <>
    <Choice label="End condition" value={value.depth === undefined ? 'Through all' : 'Blind'} options={['Through all', 'Blind']} onChange={(v) =>
      onChange({ ...value, depth: v === 'Blind' ? Math.max(5, seat + 1, threadDepth) : undefined })} />
    {value.depth !== undefined && <Dimension label="Drilled depth" value={value.depth} min={0.001} onChange={(depth) => onChange({ ...value, depth })} />}
    {profile?.type === 'tapped' && <>
      <label className="cad-check"><input type="checkbox" checked={profile.depth === undefined} onChange={(e) =>
        onChange({ ...value, profile: { ...profile, depth: e.target.checked ? undefined : Math.min(5, value.depth ?? Infinity) } })} /> Thread to full depth</label>
      {profile.depth !== undefined && <Dimension label="Thread depth" value={profile.depth} min={0.001} onChange={(depth) => onChange({ ...value, profile: { ...profile, depth } })} />}
    </>}
  </>;
}

export function HoleEditor({ value, laser, onChange }: Fields & { laser?: boolean }) {
  if (laser) return <>
    <Dimension label="Diameter" value={value.diameter} min={0.001} onChange={(diameter) => onChange({ ...value, diameter, preset: undefined })} />
    <Coordinates<Vec2> label="Location on sheet" value={[value.at[0], value.at[1]]} onChange={([x, y]) => onChange({ ...value, at: [x, y, value.at[2]] })} />
    <p className="cad-note">XY · Through sheet</p>
  </>;
  return <>
    <Choice label="Hole type" value={holeKind(value)} options={KINDS} onChange={(kind) => onChange(withHoleKind(value, kind))} />
    <CustomHoleDimensions value={value} onChange={(next) => onChange({ ...next, preset: undefined })} />
    <HoleEndCondition value={value} onChange={onChange} />
    <Coordinates label="Location" value={value.at} onChange={(at) => onChange({ ...value, at })} />
    <Coordinates label="Axis" value={value.axis ?? [0, 0, -1]} unit="" onChange={(axis) => onChange({ ...value, axis })} />
  </>;
}
