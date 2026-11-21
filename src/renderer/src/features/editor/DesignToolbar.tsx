import { Aperture, Factory, Layers3, PencilRuler } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Feature, PlaneName, Sketch } from '@core/solid';
import { PROCESS_LABEL, type Manufacturing } from '@core/types';
import { ProcessGraphic } from '@/features/parts/ProcessGraphic';
import { CadToolIcon, type CadIconName } from './CadToolIcon';
import type { HoleKind } from './HoleEditor';
import './designRibbon.css';

export type DesignTab = 'sketch' | 'features' | 'holes' | 'manufacturing';
export type { HoleKind } from './HoleEditor';
type Tool = Exclude<Feature['op'], 'step' | 'externalThread'>;
type Props = {
  tab: DesignTab;
  onTab(tab: DesignTab): void;
  onTool(op: Tool, kind?: HoleKind): void;
  onHoleWizard(): void;
  onExternalThread(): void;
  wizardActive?: boolean;
  activeWizard?: 'hole' | 'externalThread';
  finishing?: 'fillet' | 'chamfer';
  previewing?: Feature['op'] | 'cut';
  onCut(): void;
  onStartingShape?: () => void;
  locked: boolean;
  hasSolid: boolean;
  nestedDepth: number;
  laser: boolean;
  manufacturing?: Manufacturing;
  sketching: boolean;
  sketchTool: Sketch['type'] | null;
  canEditSketch: boolean;
  canFinishSketch: boolean;
  readyProfile: boolean;
  readyPlane?: PlaneName;
  onBeginSketch(kind?: Sketch['type']): void;
  onEditSketch(): void;
  onFinishSketch(): void;
  onCancelSketch(): void;
};

const TABS = [
  { id: 'sketch', name: 'Sketch', icon: PencilRuler },
  { id: 'features', name: 'Features', icon: Layers3 },
  { id: 'holes', name: 'Holes & threads', icon: Aperture },
  { id: 'manufacturing', name: 'Manufacturing', icon: Factory },
] as const;

function ToolGroup({ label, compact, children }: { label: string; compact?: boolean; children: ReactNode }) {
  return <div className="cad-ribbon-group" data-compact={compact || undefined} role="group" aria-label={label}>
    <div className="cad-ribbon-commands">{children}</div>
    <span className="cad-ribbon-group-name" aria-hidden="true">{label}</span>
  </div>;
}

function ToolButton({ icon, label, hint, disabled, active, onClick }: {
  icon: CadIconName; label: string; hint: string; disabled?: boolean; active?: boolean; onClick(): void;
}) {
  return <button type="button" className="cad-ribbon-command" aria-pressed={active} disabled={disabled} title={hint} onClick={onClick}>
    <CadToolIcon name={icon} /><span>{label}</span>
  </button>;
}

const DRAW_TOOLS = [
  ['rect', 'Rectangle', 'Draw a rectangle from two opposite corners'],
  ['circle', 'Circle', 'Draw a circle from its center to its edge'],
  ['polygon', 'Polyline', 'Join straight segments into a closed profile'],
  ['spline', 'Spline', 'Draw a smooth curve through fit points and close the profile'],
] as const;

function SketchCommands(p: Props) {
  return <>
    <ToolGroup label={p.sketching ? 'Sketch session' : 'Sketch'} compact={!p.sketching}>
      {p.sketching ? <ToolButton icon="finish" label="Finish sketch" hint={p.canFinishSketch ? 'Finish this profile' : 'Draw a closed profile to finish the sketch'} disabled={p.locked || !p.canFinishSketch} onClick={p.onFinishSketch} />
        : <ToolButton icon="sketch" label="New sketch" hint="Open the sketch plane and draw a profile" disabled={p.locked} onClick={() => p.onBeginSketch()} />}
      {!p.sketching && <ToolButton icon="edit-sketch" label="Edit sketch" hint={p.canEditSketch ? 'Edit the profile on its sketch plane' : 'Select an extrusion or revolution in the model tree to edit its sketch'} disabled={p.locked || !p.canEditSketch} onClick={p.onEditSketch} />}
      {p.sketching && <ToolButton icon="cancel" label="Cancel sketch" hint="Exit without applying this sketch" onClick={p.onCancelSketch} />}
    </ToolGroup>
    <ToolGroup label="Draw">
      {DRAW_TOOLS.map(([kind, label, hint]) => <ToolButton key={kind} icon={kind} label={label} hint={hint} disabled={p.locked} active={p.sketching && p.sketchTool === kind} onClick={() => p.onBeginSketch(kind)} />)}
    </ToolGroup>
    {!p.sketching && p.onStartingShape && <ToolGroup label="Library">
      <ToolButton icon="starting-shape" label="Starting shape" hint="Browse dimensioned starting shapes" disabled={p.locked} onClick={p.onStartingShape} />
    </ToolGroup>}
  </>;
}

const MODIFIERS = [
  ['fillet', 'Fillet', 'Round a solid edge'],
  ['chamfer', 'Chamfer', 'Bevel a solid edge'],
  ['shell', 'Shell', 'Open a face and hollow the solid to a wall thickness'],
] as const;
const PRIMITIVES = [
  ['box', 'Box', 'Add a block by its three dimensions'],
  ['cylinder', 'Cylinder', 'Add a cylinder by radius and height'],
  ['sphere', 'Sphere', 'Add a sphere by radius'],
] as const;

function FeatureCommands(p: Props) {
  const staged = p.finishing ?? p.previewing;
  const active = (op: CadIconName) => staged ? staged === op : undefined;
  const xzRequired = p.readyProfile && p.readyPlane !== 'XZ';
  return <>
    <ToolGroup label={p.readyProfile ? 'Create from closed sketch' : p.laser ? 'Sheet profile' : 'Sketch features'}>
      {(!p.laser || !p.hasSolid) && <ToolButton icon="extrude" label={p.laser ? 'Sheet profile' : 'Extrude'} hint={p.laser ? 'Create the sheet from a closed outline' : 'Extend a closed sketch in a straight line'} active={active('extrude')} disabled={p.locked} onClick={() => p.onTool('extrude')} />}
      {(!p.laser || p.hasSolid) && <ToolButton icon="cut" label={p.laser ? 'Through cut' : 'Extruded cut'} hint={p.hasSolid ? 'Remove material along a closed sketch' : 'Create a solid before cutting a profile'} active={active('cut')} disabled={p.locked || !p.hasSolid} onClick={p.onCut} />}
      {!p.laser && <ToolButton icon="revolve" label="Revolve" hint={xzRequired ? 'Revolve uses an XZ sketch about the Z axis' : 'Revolve an XZ sketch about the Z axis'} active={active('revolve')} disabled={p.locked || xzRequired} onClick={() => p.onTool('revolve')} />}
    </ToolGroup>
    {p.readyProfile ? <ToolGroup label="Profile" compact>
      <ToolButton icon="edit-sketch" label="Edit sketch" hint="Return to the plane to adjust the closed profile" disabled={p.locked} onClick={p.onEditSketch} />
      <ToolButton icon="cancel" label="Discard sketch" hint="Discard this unconsumed profile" onClick={p.onCancelSketch} />
    </ToolGroup> : <ToolGroup label="Start" compact>
      <ToolButton icon="sketch" label="New sketch" hint="Draw a closed profile on a plane" disabled={p.locked} onClick={() => p.onBeginSketch()} />
      {p.onStartingShape && <ToolButton icon="starting-shape" label="Starting shape" hint="Browse dimensioned starting shapes" disabled={p.locked} onClick={p.onStartingShape} />}
    </ToolGroup>}
    {!p.readyProfile && !p.laser && <>
      <ToolGroup label="Solid bodies" compact>
        {PRIMITIVES.map(([op, label, hint]) => <ToolButton key={op} icon={op} label={label} hint={hint} active={active(op)} disabled={p.locked} onClick={() => p.onTool(op)} />)}
        <ToolButton icon="body" label="Sub-body" hint="Create a body with its own feature sequence" active={active('body')} disabled={p.locked || p.nestedDepth >= 2} onClick={() => p.onTool('body')} />
      </ToolGroup>
      <ToolGroup label="Modify" compact>
        <ToolButton icon="hole-wizard" label="Hole Wizard" hint="Size and place a standard hole" disabled={p.locked || !p.hasSolid} onClick={p.onHoleWizard} />
        {MODIFIERS.map(([op, label, hint]) => <ToolButton key={op} icon={op} label={label} hint={p.hasSolid ? hint : 'Create a solid to modify it'} active={active(op)} disabled={p.locked || !p.hasSolid} onClick={() => p.onTool(op)} />)}
      </ToolGroup>
      <ToolGroup label="Transform" compact>
        <ToolButton icon="translate" label="Move" hint="Translate the current solid" active={active('translate')} disabled={p.locked || !p.hasSolid} onClick={() => p.onTool('translate')} />
        <ToolButton icon="rotate" label="Rotate" hint="Rotate the current solid about an axis" active={active('rotate')} disabled={p.locked || !p.hasSolid} onClick={() => p.onTool('rotate')} />
      </ToolGroup>
    </>}
  </>;
}

function HoleCommands(p: Props) {
  const disabled = p.locked || !p.hasSolid || p.wizardActive;
  return <>
    {!p.laser && <ToolGroup label="Hole design"><ToolButton icon="hole-wizard" label="Hole Wizard" hint="Choose a standard hole, then place its centers on the part" active={p.activeWizard === 'hole'} disabled={disabled} onClick={p.onHoleWizard} /></ToolGroup>}
    <ToolGroup label={p.laser ? 'Sheet cutting' : 'Drilling'}>
      <ToolButton icon="hole" label={p.laser ? 'Through hole' : 'Hole'} hint={p.laser ? 'Cut a circular opening through the sheet' : 'Drill a blind or through hole'} disabled={disabled} onClick={() => p.onTool('hole')} />
      {!p.laser && <>
        <ToolButton icon="counterbore" label="Counterbore" hint="Drill a flat-bottomed recess above a hole" disabled={disabled} onClick={() => p.onTool('hole', 'Counterbore')} />
        <ToolButton icon="countersink" label="Countersink" hint="Drill a conical seat at the mouth of a hole" disabled={disabled} onClick={() => p.onTool('hole', 'Countersink')} />
      </>}
    </ToolGroup>
    {!p.laser && <ToolGroup label="Threading"><ToolButton icon="tapped" label="Tap thread" hint="Cut a metric internal thread" disabled={disabled} onClick={() => p.onTool('hole', 'Tapped')} />
      <ToolButton icon="externalThread" label="External thread" hint="Thread the cylindrical end of a shaft with a metric die" active={p.activeWizard === 'externalThread'} disabled={disabled} onClick={p.onExternalThread} /></ToolGroup>}
  </>;
}

function ProcessSummary({ manufacturing }: { manufacturing?: Manufacturing }) {
  const steps = manufacturing?.steps?.length ?? 0;
  return <div className="cad-ribbon-route">
    {manufacturing ? <ProcessGraphic process={manufacturing.process} /> : <CadToolIcon name="manufacturing" />}
    <div><strong>{manufacturing ? PROCESS_LABEL[manufacturing.process] : 'Manufacturing route'}</strong>
      <span>{manufacturing ? [manufacturing.material, `${steps} ${steps === 1 ? 'operation' : 'operations'}`].filter(Boolean).join(' · ') : 'Choose a primary process in the properties panel.'}</span></div>
  </div>;
}

export function DesignToolbar(p: Props) {
  return <>
    <nav className="cad-tabs" aria-label="Part design tools">
      {TABS.map(({ id, name, icon: Icon }) => {
        const staged = !!p.wizardActive || !!p.finishing || !!p.previewing;
        const disabled = staged || p.sketching && id !== 'sketch' || p.readyProfile && id !== 'sketch' && id !== 'features';
        return <button key={id} type="button" className="cad-tab" aria-pressed={p.tab === id} disabled={disabled} title={disabled ? staged ? 'Apply or cancel the active tool first' : 'Finish or discard the current sketch first' : undefined} onClick={() => p.onTab(id)}><Icon size={15} />{name}</button>;
      })}
      {p.laser && <span className="cad-lane">Laser · flat sheet</span>}
    </nav>
    <div className="cad-ribbon" role="region" aria-label="Part design commands">
      {p.tab === 'sketch' && !p.readyProfile && <SketchCommands {...p} />}
      {(p.tab === 'features' || p.tab === 'sketch' && p.readyProfile) && <FeatureCommands {...p} />}
      {p.tab === 'holes' && <HoleCommands {...p} />}
      {p.tab === 'manufacturing' && <ProcessSummary manufacturing={p.manufacturing} />}
    </div>
  </>;
}
