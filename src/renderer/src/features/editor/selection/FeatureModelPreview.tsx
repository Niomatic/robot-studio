import { MousePointer2, Pencil, PencilRuler } from 'lucide-react';
import { useMemo, useState, type ComponentProps } from 'react';
import type { Topology } from '@core/solid';
import type { SectionReference } from '@core/view/section';
import type { ModuleDef, Vec3 } from '@core/types';
import { MeasuredPartPreview } from '@/features/parts/PartPreview';
import { useApp } from '@/state/store';
import { useSolid } from '@/three/solidMesh';
import { faceOfTriangle } from '@/three/topology';
import { faceSharesGeometry, featureAtPath } from '../historyOutline';
import { BoreRimTargets } from './BoreRimTargets';
import { BoreLocations } from './BoreLocations';
import { FeatureHighlight } from './FeatureHighlight';
import { facesForFeature, featureLabel, type ModelSelection } from './featureFaces';
import { sharedFaceTarget } from './sharedFaceTarget';

type FaceHit = { topology: Topology; face: number; owner: number[] };
type Props = Pick<ComponentProps<typeof MeasuredPartPreview>, 'preview' | 'view' | 'children' | 'section'>;

export function FeatureModelPreview({ module, selection, children, preview, view, section, pickSectionFace }: Props & {
  module: ModuleDef; selection: ModelSelection; pickSectionFace?: (face: SectionReference) => void;
}) {
  const solid = useSolid(preview.def ?? module);
  const { selected, features, onSelect } = selection;
  const topology = selection.topology?.faceOwners && solid && solid.hash === preview.def?.solid?.derived?.hash &&
    solid.faces.geometry.index?.count === selection.topology.indices ? selection.topology : undefined;
  const [hover, setHover] = useState<FaceHit | null>(null);
  const [picked, setPicked] = useState<FaceHit | null>(null);
  const selectedFaces = useMemo(() => facesForFeature(topology, selected), [topology, selected]);
  const operation = selected ? featureAtPath(features, selected) : undefined;
  const marks = useMemo(() => {
    const strong: number[] = [], shared: number[] = [];
    for (const face of selectedFaces) {
      const common = selected?.length && operation?.op !== 'translate' && operation?.op !== 'rotate' &&
        faceSharesGeometry(features, selected, topology?.faceOwners?.[face] ?? []);
      (common ? shared : strong).push(face);
    }
    return { strong, shared };
  }, [features, selected, selectedFaces, topology, operation]);
  const hovered = hover && hover.topology === topology ? hover.face : null;
  const hoverFaces = useMemo(() => hovered !== null && !selectedFaces.includes(hovered) ? [hovered] : [], [hovered, selectedFaces]);
  const hoveredPath = hovered !== null ? hover?.owner : undefined;
  const contributors = picked && picked.topology === topology ? topology?.faceOwners?.[picked.face] : undefined;
  const shared = !!(selected && contributors && contributors.length > 1 && contributors.some((path) => path.join('.') === selected.join('.')));
  const selectionLabel = selected ? selected.length ? featureLabel(features, selected) : module.name : '';

  function ownerAt(face: number, point?: Vec3) {
    const owners = topology?.faceOwners?.[face];
    return point && owners && owners.length > 1 ? sharedFaceTarget(features, owners, point) : owners?.[0];
  }
  function hoverFace(face: number | null, point?: Vec3) {
    const owner = face === null ? undefined : ownerAt(face, point);
    setHover((last) => topology && face !== null && owner ? (last?.topology === topology && last.face === face && last.owner === owner ? last : { topology, face, owner }) : null);
  }
  function pickFace(face: number, point?: Vec3) {
    const owner = ownerAt(face, point);
    if (!owner || !topology) return;
    setPicked({ topology, face, owner });
    onSelect(owner);
  }
  return <>
    <MeasuredPartPreview preview={preview} view={view} section={section} gridAtBase showPorts={!selected?.length}
      onPickSurface={topology ? (point, _normal, triangle) => {
        const index = faceOfTriangle(topology, triangle);
        const face = topology.faces[index];
        if (pickSectionFace) {
          if (face?.kind === 'plane') pickSectionFace({ origin: face.center, normal: face.axis });
          else useApp.getState().toast('info', 'Choose a flat face for the section plane.');
        } else pickFace(index, point);
      } : undefined}
      onHoverSurface={topology ? (point, _normal, triangle) => hoverFace(faceOfTriangle(topology, triangle), point) : undefined}
      onLeaveSurface={() => hoverFace(null)}
      onPickBackground={topology && !pickSectionFace ? () => { setPicked(null); hoverFace(null); onSelect(null); } : undefined}
      modelOverlay={solid && topology && <>
        {!pickSectionFace && <BoreRimTargets solid={solid} topology={topology} onHover={hoverFace} onPick={pickFace} />}
        <FeatureHighlight solid={solid} topology={topology} faces={marks.strong} />
        <FeatureHighlight solid={solid} topology={topology} faces={marks.shared} tone="shared" />
        <FeatureHighlight solid={solid} topology={topology} faces={hoverFaces} tone="hover" />
        {!section?.settings.enabled && operation?.op === 'hole' && <BoreLocations topology={topology} faces={selectedFaces} />}
      </>}>
      {children}
    </MeasuredPartPreview>
    {(selectionLabel || hoveredPath) && <div className="cad-model-selection" data-selected={selectionLabel ? true : undefined} data-hovered={hoveredPath ? true : undefined}>
      <span role="status" className="cad-model-selection-label" title={selectionLabel ? 'Blue faces belong to this operation. A dashed source outline locates material that was merged or removed.' : undefined}>
        <MousePointer2 size={13} aria-hidden="true" />
        <strong>{selectionLabel || (hoveredPath && featureLabel(features, hoveredPath))}</strong>
        {selected && topology && <small>{selectedFaces.length ? `${selectedFaces.length} ${selectedFaces.length === 1 ? 'face' : 'faces'}${marks.shared.length ? ' · shared geometry' : ''}` : 'No surviving face'}</small>}
        {selected && !topology && !preview.error && <small>Locating faces…</small>}
      </span>
      {selectionLabel && selection.onEdit && <div className="cad-model-edit-actions">
        <button type="button" onClick={selection.onEdit}><Pencil size={12}/>Edit feature</button>
        {selection.onEditSketch && <button type="button" onClick={selection.onEditSketch}><PencilRuler size={13}/>Edit profile in 3D</button>}
      </div>}
      {shared && <label className="cad-contributors">Shared face
        <select aria-label="Contributing features" value={selected!.join('.')} onChange={(e) => {
          const path = contributors!.find((owner) => owner.join('.') === e.target.value);
          if (path) onSelect(path);
        }}>{contributors!.map((owner) => <option key={owner.join('.')} value={owner.join('.')}>{featureLabel(features, owner)}</option>)}</select>
      </label>}
    </div>}
  </>;
}
