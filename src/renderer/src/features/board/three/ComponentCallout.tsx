import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { Box3, BufferGeometry, Float32BufferAttribute, type Group } from 'three';
import { Code2, Lock, PanelRight, X } from 'lucide-react';
import type { ComponentCallout as Callout } from './calloutModel';
import './callout.css';

interface Props {
  callout: Callout; bottom: boolean;
  /** How high the line rises above the component: a share of the board, so it clears the tallest part. */
  rise: number;
  /** The component's own group, measured for where its top is once its models are in. */
  body: React.RefObject<Group | null>;
  onCode?(partId: string, path: string): void; onDetails?(partId: string): void; onClose?(partId: string): void;
}

const stop = (event: { stopPropagation(): void }) => event.stopPropagation();

/**
 * The selected component called out in 3D (brief 169): a thin line rises from its top — down from its underside on the bottom —,
 * a dot where it starts, and beside the line's end a card with its reference, its name, what it is, a few facts, and buttons to
 * its code and its details. The card is the page's, so its text is sharp at any zoom; the line is the scene's.
 */
export function ComponentCallout({ callout, bottom, rise, body, onCode, onDetails, onClose }: Props) {
  const [top, setTop] = useState(4);
  // drei's Html picks its container when it mounts; on a board opened with this part selected the canvas connects its events
  // after that, the card moves and is never drawn into its new place. Mounted again once they are connected, it is.
  const connected = useThree((state) => !!state.events.connected);
  // Its top, measured in its own frame once its models have loaded (they come in their own time); the line starts there.
  useEffect(() => {
    const measure = () => { const group = body.current; if (!group) return; group.updateWorldMatrix(true, true); const box = new Box3().setFromObject(group), local = group.worldToLocal(box.max.clone()), low = group.worldToLocal(box.min.clone()); const next = bottom ? Math.min(local.z, low.z) : Math.max(local.z, low.z); if (Number.isFinite(next)) setTop(Math.round(next * 10) / 10); };
    measure(); const late = window.setTimeout(measure, 700), later = window.setTimeout(measure, 2000);
    return () => { window.clearTimeout(late); window.clearTimeout(later); };
  }, [body, bottom, callout.id]);
  const sign = bottom ? -1 : 1, start = top + sign * .3, end = top + sign * rise;
  const line = useMemo(() => { const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32BufferAttribute([0, 0, start, 0, 0, end], 3)); return geometry; }, [start, end]);
  useEffect(() => () => line.dispose(), [line]);
  return <group>
    <lineSegments geometry={line} renderOrder={10} raycast={() => null}><lineBasicMaterial color="#4c8dff" transparent opacity={.95} depthTest={false} /></lineSegments>
    <mesh position={[0, 0, start]} renderOrder={10} raycast={() => null}><sphereGeometry args={[.6, 16, 12]} /><meshBasicMaterial color="#4c8dff" depthTest={false} /></mesh>
    <Html key={connected ? 'connected' : 'mounting'} position={[0, 0, end]} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      {/* The card has a React root of its own inside the canvas's element: what reaches the card stops here, or the 3D view takes a
          click on a button for a click on the board (brief 172) and lets the component go. */}
      <div className="pcb-callout" data-pcb-callout={callout.id} onPointerDown={stop} onPointerUp={stop} onClick={stop} onDoubleClick={stop}>
        <div className="pcb-callout-head"><code>{callout.id}</code><b title={callout.title}>{callout.title}</b>{callout.locked && <Lock size={11} aria-label="Position locked" />}{onClose && <button className="pcb-callout-close" title="Close" aria-label="Close the callout" onClick={() => onClose(callout.id)}><X size={12} /></button>}</div>
        <div className="pcb-callout-detail" title={callout.detail}>{callout.detail}</div>
        <div className="pcb-callout-facts">{callout.facts.map((fact) => <span key={fact}>{fact}</span>)}</div>
        <div className="pcb-callout-actions">
          {callout.code && onCode && <button className="pcb-callout-btn code" title={`Open its code: ${callout.code.path}${callout.code.files > 1 ? ` (${callout.code.files} files)` : ''}`} onClick={() => onCode(callout.id, callout.code!.path)}><Code2 size={12} />Code</button>}
          {onDetails && <button className="pcb-callout-btn" title="Its details on the right" onClick={() => onDetails(callout.id)}><PanelRight size={12} />Details</button>}
        </div>
      </div>
    </Html>
  </group>;
}
