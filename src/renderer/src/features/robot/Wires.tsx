import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Drawn, PartLook } from '@/three/display';
import { buildTubes, rayHits, tubeOf, tubesBox, writtenSpans, type TubeMesh } from '@/three/tubes';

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

const BUFFERS = ['position', 'normal', 'color'] as const;
/**
 * So many wires share a mesh. One mesh for all of them would be one draw — but a graphics driver that is sent a
 * stretch of a buffer may copy the whole buffer for it: measured on 387 wires, a leg that moved cost every frame
 * some 3 ms more than a frame costs, and with bunches of this size nothing. The hexapod's 39 wires are one bunch.
 */
const BUNCH = 48;
const toLocal = new THREE.Matrix4();
const local = new THREE.Ray();

/** Where the mesh lies, for culling, picking and framing: from the boxes the tubes keep, not from its vertices. */
function bound(geometry: THREE.BufferGeometry, tubes: TubeMesh): void {
  const box = (geometry.boundingBox ??= new THREE.Box3()).makeEmpty();
  const all = tubesBox(tubes);
  if (all) box.set(new THREE.Vector3(all[0], all[1], all[2]), new THREE.Vector3(all[3], all[4], all[5]));
  box.getBoundingSphere((geometry.boundingSphere ??= new THREE.Sphere()));
}

/**
 * A bunch of wires that are shown one way — as they are, selected, see-through … — as one
 * mesh in the material the parts have for that. When the wires move, the buffers that are
 * there are written again — the stretches of the wires that moved, and only those are sent
 * to the graphics card; a new mesh is made only when a wire comes, goes or changes its length.
 */
function Tubes({ wires, look, style, onPick, onMenu }: { wires: WireDrawn[]; look: PartLook; style: Drawn } & WireHandlers) {
  const invalidate = useThree((s) => s.invalidate);
  const mesh = useMemo(() => new THREE.Mesh(), []);
  const built = useRef<{ tubes: TubeMesh | null; wires: WireDrawn[] }>({ tubes: null, wires: [] });
  // Tube by tube: the graphics card has it as it is. A view that is not drawn for a while (a hidden window) sends what piled up as one stretch a tube, however often each was written.
  const sent = useRef<boolean[]>([]);
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);
  // Another display style is another material on the same mesh: nothing is built again.
  useLayoutEffect(() => {
    mesh.material = style.tube;
    mesh.castShadow = mesh.receiveShadow = style.shadows;
    invalidate();
  }, [mesh, style, invalidate]);

  // A ray is tried on the wires whose box it crosses: three by itself would try every triangle of every wire.
  useLayoutEffect(() => {
    mesh.raycast = (raycaster, intersects) => {
      const { tubes } = built.current;
      if (!tubes) return;
      local.copy(raycaster.ray).applyMatrix4(toLocal.copy(mesh.matrixWorld).invert());
      for (const hit of rayHits(tubes, local.origin.toArray(), local.direction.toArray())) {
        const point = local.at(hit.distance, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
        const distance = raycaster.ray.origin.distanceTo(point);
        if (distance >= raycaster.near && distance <= raycaster.far) intersects.push({ distance, point, object: mesh, faceIndex: hit.triangle });
      }
    };
  }, [mesh]);

  useLayoutEffect(() => {
    const { tubes: before, wires: drawn } = built.current;
    // A wire that lies as it did when it was last built (the same line, the same thickness and colour) is not written again.
    const kept = wires.map((wire, i) => drawn[i]?.id === wire.id && drawn[i].path === wire.path && drawn[i].radius === wire.radius && drawn[i].color === wire.color);
    const tubes = buildTubes(wires.map((wire) => ({ path: wire.path, radius: wire.radius, color: linearOf(wire.color) })), before ?? undefined, kept);
    built.current = { tubes, wires };
    if (tubes === before) {
      // Nothing moved: the picture stands.
      if (kept.every(Boolean)) return;
      kept.forEach((same, n) => {
        if (!same) sent.current[n] = false;
      });
      const spans = writtenSpans(tubes, sent.current);
      for (const name of BUFFERS) {
        const buffer = mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
        buffer.clearUpdateRanges();
        for (const [from, count] of spans) buffer.addUpdateRange(from, count);
        buffer.needsUpdate = true;
      }
    } else {
      mesh.geometry.dispose();
      mesh.geometry = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(tubes.positions, 3);
      // Sent: every wire is as the card has it again.
      position.onUpload(() => sent.current.fill(true));
      mesh.geometry.setAttribute('position', position);
      mesh.geometry.setAttribute('normal', new THREE.BufferAttribute(tubes.normals, 3));
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(tubes.colors, 3));
      mesh.geometry.setIndex(new THREE.BufferAttribute(tubes.index, 1));
      sent.current = wires.map(() => true);
    }
    bound(mesh.geometry, tubes);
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
 * parts — and drawn together, in bunches: a mesh, and so a draw, for every 48 wires that are
 * shown one way. A wire's bunch is its place among the wires, so a wire that is picked or
 * moves makes its own bunch anew or writes into it, and leaves the others alone.
 */
export function Wires({ wires, styleOf, onPick, onMenu }: { wires: WireDrawn[]; styleOf(look: PartLook): Drawn } & WireHandlers) {
  const byLook = useMemo(() => {
    const groups = new Map<string, { look: PartLook; wires: WireDrawn[] }>();
    wires.forEach((wire, n) => {
      const key = `${wire.look}:${Math.floor(n / BUNCH)}`;
      const group = groups.get(key);
      if (group) group.wires.push(wire);
      else groups.set(key, { look: wire.look, wires: [wire] });
    });
    return [...groups];
  }, [wires]);
  return (
    <>
      {byLook.map(([key, { look, wires: shown }]) => (
        <Tubes key={key} wires={shown} look={look} style={styleOf(look)} onPick={onPick} onMenu={onMenu} />
      ))}
    </>
  );
}
