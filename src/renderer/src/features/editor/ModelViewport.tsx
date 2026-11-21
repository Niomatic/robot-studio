import { Box, ChevronDown, Focus, View, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { Bounds, ModuleDef, Vec3 } from '@core/types';
import { geometryBounds } from '@core/geometry';
import { SectionButton, SectionTools } from '@/three/section/SectionTools';
import { useSectionView } from '@/three/section/useSectionView';
import { MeasuredPartPreview, type PickSurface, type useKernelPreview } from '@/features/parts/PartPreview';
import { CadToolIcon } from './CadToolIcon';
import { DimensionSnapControl } from './preview/DimensionSnapControl';
import { FeatureModelPreview } from './selection/FeatureModelPreview';
import type { ModelSelection } from './selection/featureFaces';
import './modelViewport.css';

const VIEWS: Record<string, Vec3> = {
  Isometric: [1, -1.25, 0.85], Top: [0, -0.00001, 1], Front: [0, -1, 0], Right: [1, 0, 0],
};

/** The same projected datum planes as the shortcuts in the model tree. */
function DatumPlanes({ laser }: { laser: boolean }) {
  return <svg className="cad-datums" viewBox="0 0 338 214" aria-label={laser ? 'The XY sheet plane' : 'The XY, XZ and YZ reference planes'} role="img">
    <g transform="translate(170 109)">
      {!laser && <>
      <g className="cad-datum yz" transform="matrix(-.92 .43 0 -1 0 0)">
        <rect x="-56" y="-34" width="112" height="82" /><path d="M -56 0 H 56 M 0 -34 V 48" />
      </g>
      <g className="cad-datum xz" transform="matrix(.92 .43 0 -1 0 0)">
        <rect x="-56" y="-34" width="112" height="82" /><path d="M -56 0 H 56 M 0 -34 V 48" />
      </g>
      </>}
      <g className="cad-datum xy" transform="matrix(.92 .43 -.92 .43 0 0)">
        <rect x="-56" y="-56" width="112" height="112" />
        <path d="M -56 -28 H 56 M -56 0 H 56 M -56 28 H 56 M -28 -56 V 56 M 0 -56 V 56 M 28 -56 V 56" />
      </g>
      <g className="cad-datum-axis x"><path d="M 0 0 L 66 31 m -6 -4 6 4 -7 -1" /><text x="71" y="37">X</text></g>
      <g className="cad-datum-axis y"><path d="M 0 0 L -66 31 m 6 -4 -6 4 7 -1" /><text x="-81" y="37">Y</text></g>
      <g className="cad-datum-axis z"><path d="M 0 0 V -63 m -2.5 6 2.5 -6 2.5 6" /><text x="-3" y="-69">Z</text></g>
      <circle className="cad-datum-origin" r="3.3" />
    </g>
    <g className="cad-datum-labels">{!laser && <><path d="M 69 51 H 94 l 26 20 M 267 51 H 245 l -26 20" /><text x="29" y="54">Front</text><text x="273" y="54">Right</text></>}
      <path d="M 245 173 h -27 l -27 -23" /><text x="251" y="177">Top</text>
    </g>
  </svg>;
}

export function ModelViewport({ module, preview, name, locked, laser = false, onNewSketch, onStartingShape, onPickSurface, onHoverSurface, onLeaveSurface, onCancelPick, pickHint, picking, cancelPickLabel, children, selection, featurePreview, showSnap = featurePreview, frameBounds, sectionTarget }: {
  module: ModuleDef | null;
  preview: ReturnType<typeof useKernelPreview>;
  name: string;
  locked: boolean;
  laser?: boolean;
  onNewSketch?(): void;
  onStartingShape?: () => void;
  onPickSurface?: PickSurface;
  onHoverSurface?: PickSurface;
  onLeaveSurface?(): void;
  pickHint?: string;
  picking?: boolean;
  selection?: ModelSelection;
  featurePreview?: boolean;
  showSnap?: boolean;
  frameBounds?: Bounds;
  sectionTarget?: string;
  cancelPickLabel?: string;
  children?: ReactNode;
  onCancelPick?(): void;
}) {
  const [view, setView] = useState<{ request: number; direction?: Vec3 }>({ request: 0 });
  const section = useSectionView(sectionTarget);
  const [pickFace, setPickFace] = useState(false);
  const pickingFace = section.settings.enabled && pickFace;
  useEffect(() => {
    if (!section.settings.enabled) setPickFace(false);
  }, [section.settings.enabled]);
  useEffect(() => {
    if (!pickingFace) return;
    const cancel = () => setPickFace(false);
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, [pickingFace]);
  const def = preview.def ?? module;
  const bounds = frameBounds ?? def?.solid?.derived?.bounds ?? preview.measured?.bounds ?? (def ? geometryBounds(def.geometry) : null);
  const orient = (direction?: Vec3) => setView((last) => ({ request: last.request + 1, direction }));
  return <section className="cad-viewport cad-model-stage" data-picking={picking || pickingFace || undefined} data-empty={module ? undefined : true} aria-label={`${name || 'Part'} model space`}>
    <header className="cad-model-head"><span><Box size={14} /> {featurePreview ? 'Feature preview' : 'Model space'}</span>
      {module && <div className="cad-model-views" role="group" aria-label="Camera views">
        {showSnap && <DimensionSnapControl />}
        <button type="button" title="Fit model to view" onClick={() => orient()}><Focus size={15} />Fit</button>
        <SectionButton section={section} disabled={!bounds} />
        <label><View size={15} /><span>Views</span><ChevronDown size={12} />
          <select aria-label="Orient model" value="" onChange={(e) => orient(VIEWS[e.target.value])}>
            <option value="" disabled>Choose a view</option>
            {Object.keys(VIEWS).map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>}
    </header>
    {module ? selection ? <FeatureModelPreview module={module} selection={selection} preview={preview} view={view} section={section}
      pickSectionFace={pickingFace ? (face) => { section.useReference(face); setPickFace(false); } : undefined}>{children}</FeatureModelPreview> :
      <MeasuredPartPreview preview={preview} view={view} section={section} onPickSurface={onPickSurface} onHoverSurface={onHoverSurface} onLeaveSurface={onLeaveSurface} frameBounds={frameBounds} gridAtBase={featurePreview} showPorts={!featurePreview} showMeasurements={!featurePreview}>{children}</MeasuredPartPreview> : <div className="cad-model-start">
      <DatumPlanes laser={laser} />
      <h2>Create the first feature</h2>
      <div className="cad-model-start-actions">
        <button type="button" className="btn primary" disabled={locked} onClick={onNewSketch}><CadToolIcon name="sketch" size={24} /> New sketch</button>
        {onStartingShape && <button type="button" className="btn" disabled={locked} onClick={onStartingShape}><CadToolIcon name="starting-shape" size={24} /> Starting shape</button>}
      </div>
    </div>}
    {module && bounds && <SectionTools section={section} bounds={bounds} pickingFace={pickingFace}
      onUseFace={selection?.topology ? () => setPickFace(!pickFace) : undefined} />}
    {(onPickSurface || picking) && <div className="cad-model-pick" role="status">{pickHint ?? 'Click a face to locate the hole'}<button type="button" className="btn sm" onClick={onCancelPick}><X size={13} />{cancelPickLabel ?? (pickHint ? 'Done picking' : 'Cancel')}</button></div>}
  </section>;
}
