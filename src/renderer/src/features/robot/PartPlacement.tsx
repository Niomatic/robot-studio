import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Group, LineBasicMaterial, MeshBasicMaterial, Vector3 } from 'three';
import { geometryBounds } from '@core/geometry';
import { moduleGroup } from '@core/groups';
import type { RobotPartsAction } from '@core/protocol';
import type { ModuleDef } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { ModuleMeshes } from '@/three/Scene';
import { savedView } from './CameraRig';
import { cancelPartPlacement } from './fromParts';
import { placementPoint } from './placementPoint';

const paint = new MeshBasicMaterial({ color: '#438cfc', transparent: true, opacity: 0.46, depthTest: false, depthWrite: false });
const materials = { metal: paint, plastic: paint, rubber: paint, pcb: paint, emissive: paint };
const edges = new LineBasicMaterial({ color: '#579cff', depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 });

type Action = Extract<RobotPartsAction, { kind: 'place' }>;
type Cursor = { clientX: number; clientY: number };

export function PartPlacement({ action, def, onReady }: { action: Action; def: ModuleDef; onReady(action: Action): void }) {
  const get = useThree((s) => s.get);
  const canvas = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const preview = useRef<Group>(null);
  const cursor = useRef<Cursor | null>(null);
  const offset = useMemo(() => {
    const bounds = def.solid?.derived?.bounds ?? geometryBounds(def.geometry);
    return new Vector3(...bounds.min).lerp(new Vector3(...bounds.max), 0.5);
  }, [def]);

  function at(point: Cursor) {
    const { camera, controls } = get();
    const target = (controls as { target?: Vector3 } | null)?.target ?? savedView.target;
    return placementPoint(camera, target, point.clientX, point.clientY, canvas.getBoundingClientRect(), offset);
  }

  useFrame(() => {
    const point = cursor.current && at(cursor.current);
    if (!preview.current) return;
    preview.current.visible = !!point;
    if (point) preview.current.position.fromArray(point);
  });

  useLayoutEffect(() => {
    let down: Cursor | null = null;
    let dragged = false;
    const withinPress = (point: Cursor) => down && Math.hypot(point.clientX - down.clientX, point.clientY - down.clientY) <= 3;
    const pointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      down = event;
      dragged = false;
    };
    const pointerMove = (event: PointerEvent) => {
      cursor.current = event;
      if (down && !withinPress(event)) dragged = true;
      invalidate();
    };
    const pointerLeave = () => {
      down = null;
      cursor.current = null;
      invalidate();
    };
    const click = (event: MouseEvent) => {
      event.stopPropagation();
      const position = event.button === 0 && !dragged && withinPress(event) && at(event);
      down = null;
      if (!position || useApp.getState().robotFromParts !== action) return;
      cancelPartPlacement();
      void dispatch<{ id: string }>({ type: 'part.add', moduleId: def.id, assemblyId: action.assemblyId, position }, action.filePath).then((result) => {
        const state = useApp.getState();
        if (!result || state.filePath !== action.filePath || state.workspace !== 'assembly' || state.robotFromParts) return;
        const group = moduleGroup(def);
        if (state.groupView[group] === 'hidden') state.setGroupView(group, 'shown');
        state.select([result.id]);
      });
    };
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerleave', pointerLeave);
    canvas.addEventListener('pointercancel', pointerLeave);
    canvas.addEventListener('click', click);
    onReady(action);
    return () => {
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerleave', pointerLeave);
      canvas.removeEventListener('pointercancel', pointerLeave);
      canvas.removeEventListener('click', click);
    };
  }, [action, canvas, def, get, invalidate, offset, onReady]);

  return <group ref={preview} visible={false}><ModuleMeshes def={def} materials={materials} edges={edges} /></group>;
}
