import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Drawn, PartLook } from '@/three/display';
import { buildTubes, tubeOf, type TubeMesh } from '@/three/tubes';

/** A wire to draw: the line it runs along (flat xyz), how thick it is, its own colour, and how it is shown. */
export interface WireDrawn {
  id: string;
  path: ArrayLike<number>;
  radius: number;
  color: string;
  look: PartLook;
}

/** What a wire answers to: a click picks it, a right-click asks for its menu at that point of the window. */
interface WireHandlers {
  onPick(id: string, add: boolean): void;
  onMenu(id: string, x: number, y: number): void;
}

/** A colour as the buffers want it (linear rgb), worked out once. */
const linear = new Map<string, number[]>();
const linearOf = (color: string): number[] => {
  let known = linear.get(color);
  if (!known) linear.set(color, (known = new THREE.Color(color).toArray()));
  return known;
};

/**
 * The wires that are shown one way — as they are, selected, see-through … — as one mesh in
 * the material the parts have for that. When the wires move, the buffers that are there are
 * written again; a new mesh is made only when a wire comes, goes or changes its length.
 */
function Tubes({ wires, look, style, onPick, onMenu }: { wires: WireDrawn[]; look: PartLook; style: Drawn } & WireHandlers) {
  const invalidate = useThree((s) => s.invalidate);
  const mesh = useMemo(() => new THREE.Mesh(), []);
  const built = useRef<{ tubes: TubeMesh | null; wires: WireDrawn[] }>({ tubes: null, wires: [] });
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);
  // Another display style is another material on the same mesh: nothing is built again.
  useLayoutEffect(() => {
    mesh.material = style.tube;
    mesh.castShadow = mesh.receiveShadow = style.shadows;
    invalidate();
  }, [mesh, style, invalidate]);

  useLayoutEffect(() => {
    const { tubes: before, wires: drawn } = built.current;
    // A wire that lies as it did when it was last built (the same line, the same thickness and colour) is not written again.
    const kept = wires.map((wire, i) => drawn[i]?.id === wire.id && drawn[i].path === wire.path && drawn[i].radius === wire.radius && drawn[i].color === wire.color);
    const tubes = buildTubes(wires.map((wire) => ({ path: wire.path, radius: wire.radius, color: linearOf(wire.color) })), before ?? undefined, kept);
    built.current = { tubes, wires };
    if (tubes === before) {
      // Nothing moved: the picture stands.
      if (kept.every(Boolean)) return;
      for (const name of ['position', 'normal', 'color']) mesh.geometry.getAttribute(name).needsUpdate = true;
    } else {
      mesh.geometry.dispose();
      mesh.geometry = new THREE.BufferGeometry();
      mesh.geometry.setAttribute('position', new THREE.BufferAttribute(tubes.positions, 3));
      mesh.geometry.setAttribute('normal', new THREE.BufferAttribute(tubes.normals, 3));
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(tubes.colors, 3));
      mesh.geometry.setIndex(new THREE.BufferAttribute(tubes.index, 1));
    }
    mesh.geometry.computeBoundingSphere();
    invalidate();
  }, [wires, mesh, invalidate]);

  // Context only (outside the opened sub-assembly, or its group made see-through): not clicked.
  const context = look === 'ghost' || look === 'faded';
  // The wire under the cursor — unless the cursor travelled between press and release: that was a drag, not a pick.
  const hit = (e: ThreeEvent<MouseEvent>): WireDrawn | undefined => {
    const { tubes, wires: drawn } = built.current;
    const wire = tubes && e.faceIndex != null ? drawn[tubeOf(tubes, e.faceIndex)] : undefined;
    if (!wire || e.delta > 3) return undefined;
    e.stopPropagation();
    return wire;
  };
  const pick = (e: ThreeEvent<MouseEvent>) => {
    const wire = hit(e);
    if (wire) onPick(wire.id, e.shiftKey || e.ctrlKey);
  };
  const menu = (e: ThreeEvent<MouseEvent>) => {
    const wire = hit(e);
    if (wire) onMenu(wire.id, e.nativeEvent.clientX, e.nativeEvent.clientY);
  };
  return <primitive object={mesh} onClick={context ? undefined : pick} onContextMenu={context ? undefined : menu} />;
}

/**
 * All the wires of the robot (briefs 69, 72): solid, as thick as they are, lit like the
 * parts — and drawn together. One mesh for every way of showing a wire that is in use, so
 * as a rule one draw for all of them, however many there are.
 */
export function Wires({ wires, styleOf, onPick, onMenu }: { wires: WireDrawn[]; styleOf(look: PartLook): Drawn } & WireHandlers) {
  const byLook = useMemo(() => {
    const groups = new Map<PartLook, WireDrawn[]>();
    for (const wire of wires) groups.set(wire.look, [...(groups.get(wire.look) ?? []), wire]);
    return [...groups];
  }, [wires]);
  return (
    <>
      {byLook.map(([look, shown]) => (
        <Tubes key={look} wires={shown} look={look} style={styleOf(look)} onPick={onPick} onMenu={onMenu} />
      ))}
    </>
  );
}
