import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, type ReactNode } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { Lock, X } from 'lucide-react';
import './callout.css';

/** What a callout says: who the thing is, what it is, a few facts. */
export interface CalloutContent { id: string; title: string; detail: string; facts: string[]; locked?: boolean }

/** A button of the card; `strong` is the one it is mostly for. */
export interface CalloutAction { label: string; icon: ReactNode; title: string; strong?: boolean; run(): void }

const stop = (event: { stopPropagation(): void }) => event.stopPropagation();

/**
 * A thing called out in 3D, as films do it (briefs 169, 183): a thin line rises along the local +Z from `start` to `end`, a dot
 * where it starts, and beside the line's end a card with the thing's name, what it is, a few facts and its buttons. The card is
 * the page's, so its text is sharp at any zoom; the line is the scene's.
 */
export function Callout({ start, end, content, actions, onClose }: { start: number; end: number; content: CalloutContent; actions: CalloutAction[]; onClose?(): void }) {
  // drei's Html picks its container when it mounts; on a view opened with this thing selected the canvas connects its events
  // after that, the card moves and is never drawn into its new place. Mounted again once they are connected, it is.
  const connected = useThree((state) => !!state.events.connected);
  const line = useMemo(() => { const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32BufferAttribute([0, 0, start, 0, 0, end], 3)); return geometry; }, [start, end]);
  useEffect(() => () => line.dispose(), [line]);
  // The dot where the line stands on the thing: as large as the line is long, so it reads on a board and on a robot alike.
  const dot = Math.max(.6, Math.abs(end - start) / 25);
  return <group>
    <lineSegments geometry={line} renderOrder={10} raycast={() => null}><lineBasicMaterial color="#4c8dff" transparent opacity={.95} depthTest={false} /></lineSegments>
    <mesh position={[0, 0, start]} renderOrder={10} raycast={() => null}><sphereGeometry args={[dot, 16, 12]} /><meshBasicMaterial color="#4c8dff" depthTest={false} /></mesh>
    <Html key={connected ? 'connected' : 'mounting'} position={[0, 0, end]} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      {/* The card has a React root of its own inside the canvas's element: what reaches the card stops here, or the 3D view takes a
          click on a button for a click on nothing and lets the thing go (brief 172). */}
      <div className="callout" data-callout={content.id} onPointerDown={stop} onPointerUp={stop} onClick={stop} onDoubleClick={stop}>
        <div className="callout-head"><code>{content.id}</code><b title={content.title}>{content.title}</b>{content.locked && <Lock size={11} aria-label="Position locked" />}{onClose && <button className="callout-close" title="Close" aria-label="Close the callout" onClick={onClose}><X size={12} /></button>}</div>
        <div className="callout-detail" title={content.detail}>{content.detail}</div>
        <div className="callout-facts">{content.facts.map((fact) => <span key={fact}>{fact}</span>)}</div>
        <div className="callout-actions">
          {actions.map((action) => <button key={action.label} className={'callout-btn' + (action.strong ? ' strong' : '')} title={action.title} onClick={action.run}>{action.icon}{action.label}</button>)}
        </div>
      </div>
    </Html>
  </group>;
}
