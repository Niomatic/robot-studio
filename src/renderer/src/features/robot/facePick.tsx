import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ModuleDef } from '@core/types';
import { useApp } from '@/state/store';
import { useSolid } from '@/three/solidMesh';
import { faceOfTriangle, useTopology } from '@/three/topology';

/** One face of a solid part drawn over it: the face under the cursor, or the one that was picked. */
export function FaceHighlight({ def, face, strong }: { def: ModuleDef; face: number; strong: boolean }) {
  const solid = useSolid(def);
  const topology = useTopology(def.id, def.solid?.derived?.hash);
  const geometry = useMemo(() => {
    const source = solid?.faces.geometry;
    const range = topology?.faceRanges[face];
    // The ranges belong to one mesh; with any other they would light up the wrong triangles.
    if (!source?.index || !range || topology!.indices !== source.index.count) return null;
    const piece = new THREE.BufferGeometry();
    piece.setAttribute('position', source.getAttribute('position'));
    piece.setIndex(new THREE.BufferAttribute((source.index.array as Uint32Array).subarray(range[0], range[0] + range[1]), 1));
    return piece;
  }, [solid, topology, face]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} renderOrder={12} raycast={() => null}>
      <meshBasicMaterial color={strong ? '#4c8dff' : '#9dc1ff'} transparent opacity={strong ? 0.85 : 0.45} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} side={THREE.DoubleSide} />
    </mesh>
  );
}

interface FacePick {
  /** The face under the cursor, when it is not the picked one. */
  hover: number | null;
  picked: number | null;
  onPointerMove(e: ThreeEvent<PointerEvent>): void;
  onPointerOut(): void;
  /** Picks the face that was clicked; false when there is none there. */
  pick(e: ThreeEvent<MouseEvent>): boolean;
}

/**
 * Picking faces on one part, while the view is in pick mode and the part has a solid of
 * its own: the face under the cursor lights up, a click picks it (the inspector then
 * says what it is). Null when there is nothing to pick on this part.
 */
export function useFacePick(partId: string, def: ModuleDef): FacePick | null {
  const active = useApp((s) => s.pickMode) && !!def.solid?.derived;
  const picked = useApp((s) => (s.pickedFace?.partId === partId ? s.pickedFace.face : null));
  const setPicked = useApp((s) => s.setPickedFace);
  const topology = useTopology(def.id, active ? def.solid?.derived?.hash : undefined);
  const solid = useSolid(def);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!active) setHover(null);
  }, [active]);
  if (!active) return picked === null ? null : { hover: null, picked, onPointerMove: () => undefined, onPointerOut: () => undefined, pick: () => false };

  /** The face under the cursor: only when the nearest surface the ray meets is this part's own solid. */
  const faceAt = (e: ThreeEvent<PointerEvent | MouseEvent>): number | null => {
    const first = e.intersections.find((i) => (i.object as THREE.Mesh).isMesh);
    if (!topology || !first || first.eventObject !== e.eventObject || first.faceIndex == null) return null;
    if ((first.object as THREE.Mesh).geometry !== solid?.faces.geometry) return null;
    const face = faceOfTriangle(topology, first.faceIndex);
    return face >= 0 ? face : null;
  };

  return {
    hover: hover === picked ? null : hover,
    picked,
    onPointerMove: (e) => setHover(faceAt(e)),
    onPointerOut: () => setHover(null),
    pick(e) {
      const face = faceAt(e);
      if (face === null) return false;
      setPicked({ partId, face });
      return true;
    },
  };
}
