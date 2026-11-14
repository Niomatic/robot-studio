import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ModuleDef } from '@core/types';
import { useApp } from '@/state/store';
import { solidFailure, useSolid, type SolidGeometry } from '@/three/solidMesh';
import { faceFromPick, faceOfTriangle, geometryFailure, useGeometry, type GeometrySnapshot } from '@/three/topology';

/** One face of a solid part drawn over it: the face under the cursor, or the one that was picked. */
export function FaceHighlight({ snapshot, solid, face, strong }: { snapshot: GeometrySnapshot; solid: SolidGeometry; face: number; strong: boolean }) {
  const theme = useApp((s) => s.theme);
  const color = useMemo(() => getComputedStyle(document.documentElement).getPropertyValue(strong ? '--accent' : '--accent-hover').trim(), [theme, strong]);
  const topology = snapshot.topology;
  const geometry = useMemo(() => {
    const source = solid.faces.geometry;
    const range = topology.faceRanges[face];
    if (solid.hash !== snapshot.hash || !source.index || !range || topology.indices !== source.index.count) return null;
    const piece = new THREE.BufferGeometry();
    piece.setAttribute('position', source.getAttribute('position'));
    piece.setIndex(new THREE.BufferAttribute((source.index.array as Uint32Array).subarray(range[0], range[0] + range[1]), 1));
    return piece;
  }, [solid, snapshot.hash, topology, face]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} renderOrder={12} raycast={() => null}>
      <meshBasicMaterial color={color} transparent opacity={strong ? 0.85 : 0.45} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} side={THREE.DoubleSide} />
    </mesh>
  );
}

interface FacePick {
  snapshot: GeometrySnapshot | null;
  solid: SolidGeometry | null;
  /** The face under the cursor, when it is not the picked one. */
  hover: number | null;
  picked: number | null;
  onPointerMove(e: ThreeEvent<PointerEvent>): void;
  onPointerOut(): void;
  /** Picks the face that was clicked; false when there is none there. */
  pick(e: ThreeEvent<MouseEvent>): boolean;
}

/**
 * Catalog and custom parts use one snapshot while picking. Ordinary rendering remains
 * unchanged until that exact mesh arrives; clicks never interpret a primitive's triangles as CAD faces.
 */
export function useFacePick(partId: string, def: ModuleDef, enabled = true): FacePick | null {
  const active = useApp((s) => s.pickMode) && enabled;
  const selection = useApp((s) => s.pickedFace?.partId === partId ? s.pickedFace : null);
  const setPicked = useApp((s) => s.setPickedFace);
  const toast = useApp((s) => s.toast);
  const snapshot = useGeometry(def, enabled && (active || selection !== null));
  const solid = useSolid(def, snapshot?.hash ?? null);
  const picked = faceFromPick(snapshot, selection, partId) ? selection!.face : null;
  const [hover, setHover] = useState<{ face: number; hash: string } | null>(null);
  useEffect(() => {
    setHover(null);
    if (selection && (!snapshot || selection.hash !== snapshot.hash)) setPicked(null);
  }, [active, snapshot?.hash, selection, setPicked]);
  if (!active && picked === null) return null;

  /** The face under the cursor: only when the nearest surface the ray meets is this part's own solid. */
  const faceAt = (e: ThreeEvent<PointerEvent | MouseEvent>): number | null => {
    const first = e.intersections.find((i) => (i.object as THREE.Mesh).isMesh);
    if (!active || !snapshot || !solid || solid.hash !== snapshot.hash || !first || first.eventObject !== e.eventObject || first.faceIndex == null) return null;
    if ((first.object as THREE.Mesh).geometry !== solid?.faces.geometry) return null;
    const face = faceOfTriangle(snapshot.topology, first.faceIndex);
    return face >= 0 ? face : null;
  };

  return {
    snapshot,
    solid,
    hover: hover && hover.hash === snapshot?.hash && hover.face !== picked ? hover.face : null,
    picked,
    onPointerMove: (e) => {
      const face = faceAt(e);
      const hash = snapshot?.hash;
      setHover((current) => face === null || !hash ? null : current?.face === face && current.hash === hash ? current : { face, hash });
    },
    onPointerOut: () => setHover(null),
    pick(e) {
      if (active && (!snapshot || !solid)) {
        const error = geometryFailure(def) ?? (snapshot ? solidFailure(snapshot.hash) : undefined);
        toast(error ? 'error' : 'info', error ?? 'The exact geometry is loading. Try picking again in a moment.');
        return false;
      }
      const face = faceAt(e);
      if (face === null) return false;
      setPicked({ partId, face, hash: snapshot!.hash });
      return true;
    },
  };
}
