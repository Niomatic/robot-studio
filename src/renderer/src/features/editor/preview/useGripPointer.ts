import { useEffect, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';

/** The pointer owns the viewport until release, even when it travels outside the projected grip. */
export function useGripPointer(onDrag?: (active: boolean) => void) {
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const release = useRef<(() => void) | null>(null);
  const [dragging, setDragging] = useState(false);
  useEffect(() => () => release.current?.(), []);
  function start(event: PointerEvent, onMove: (e: PointerEvent) => void) {
    if (event.button !== 0 || release.current) return;
    event.preventDefault();
    const wasEnabled = controls?.enabled;
    if (controls) controls.enabled = false;
    setDragging(true); onDrag?.(true);
    const move = (e: PointerEvent) => { if (e.pointerId === event.pointerId) onMove(e); };
    function done(e?: PointerEvent) {
      if (e && e.pointerId !== event.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', done);
      window.removeEventListener('pointercancel', done);
      window.removeEventListener('blur', blur);
      if (controls && wasEnabled !== undefined) controls.enabled = wasEnabled;
      release.current = null;
      setDragging(false); onDrag?.(false);
    }
    const blur = () => done();
    release.current = done;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', done);
    window.addEventListener('pointercancel', done);
    window.addEventListener('blur', blur);
  }
  return { dragging, start };
}
