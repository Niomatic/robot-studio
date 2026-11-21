import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import { CadToolIcon } from './CadToolIcon';
import { Choice, PLANES } from './FeatureInputs';
import type { ProfileSession } from './profileHistory';
import { SketchProperties } from './sketch/SketchProperties';
import { SketchPointEntry } from './sketch/SketchPointEntry';

export function SketchInspector({ session, laser, hasBody, revolve, building, onPlane, onProfile, onPointsChange, selectedVertex, onSelectVertex, onExtrude, onEdit }: {
  session: ProfileSession;
  laser: boolean;
  hasBody: boolean;
  revolve: boolean;
  building: boolean;
  onPlane(plane: PlaneName): void;
  onProfile(value: Sketch): void;
  onPointsChange(points: Vec2[]): void;
  selectedVertex: number;
  onSelectVertex(index: number): void;
  onExtrude(): void;
  onEdit(): void;
}) {
  if (session.stage === 'ready') return <div className="cad-properties cad-profile-next">
    <p>{laser ? 'Use this profile to cut the sheet.' : 'Choose a feature for this closed profile.'}</p>
    <button type="button" className="btn primary" onClick={onExtrude}><CadToolIcon name={laser && hasBody ? 'cut' : 'extrude'} size={21} />{laser ? hasBody ? 'Through cut' : 'Create sheet' : 'Extrude sketch'}</button>
    <button type="button" className="btn sm" onClick={onEdit}>Edit sketch</button>
  </div>;

  return <div className="cad-properties">
    {session.intent && <div className="cad-sketch-target"><CadToolIcon name={session.intent} size={27} /><span>{session.intent === 'revolve' ? 'Revolve' : session.intent === 'cut' ? 'Extruded cut' : 'Extrude'}</span></div>}
    {laser || revolve ? <span className="cad-plane-info">{session.plane} plane · {laser ? 'Laser sheet' : 'Revolve about Z'}</span>
      : <Choice label="Sketch plane" value={session.plane} options={PLANES} onChange={onPlane} />}
    {session.tool ? <SketchPointEntry key={session.plane + session.tool} tool={session.tool} points={session.points} plane={session.plane} onPointsChange={onPointsChange} onProfile={onProfile} />
      : <SketchProperties value={session.value} plane={session.plane} onChange={onProfile} selectedVertex={selectedVertex} onSelectVertex={onSelectVertex} />}
    {revolve && <p className="cad-note">Draw the section on one side of the vertical Z axis.</p>}
    {building && <p className="cad-note">Building the reference body…</p>}
  </div>;
}
