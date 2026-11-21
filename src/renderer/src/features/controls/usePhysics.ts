import { useEffect, useRef, type RefObject } from 'react';
import type { BaseVelocity } from '@core/drivebase';
import { client } from '@/state/api';
import { useApp } from '@/state/store';

/** How often the window tells the engine where the joints should go — which also says it is still here. */
const SEND_MS = 50;

/**
 * Physics for the Controls place (brief 47). While on, the robot stands in the physics
 * engine on the server: the pose Test drive would show becomes what the servos are asked
 * for, and the robot is drawn where the engine says it really is — under gravity, on the
 * ground, with the strength its servos have. While off nothing runs, here or there.
 * `onEnded` is called when the server ends the drive by itself (the design changed). Another `run` starts it over: the
 * robot stands as built again.
 */
export function usePhysics(on: boolean, onEnded: () => void, run: number, velocity: RefObject<BaseVelocity | undefined>): void {
  const ended = useApp((s) => s.simEnded);
  const seen = useRef(ended);
  const whenEnded = useRef(onEnded);
  whenEnded.current = onEnded;

  useEffect(() => {
    if (ended === seen.current) return;
    seen.current = ended;
    if (on) whenEnded.current();
  }, [ended, on]);

  useEffect(() => {
    if (!on) return;
    let alive = true;
    let timer = 0;
    void client.call('sim.start').then(() => {
      if (!alive) return;
      // The pose the kinematic preview holds is the target; none means "stand as built".
      timer = window.setInterval(() => void client.call('sim.targets', {
        joints: useApp.getState().jointPreview ?? {}, baseVelocity: velocity.current,
      }).catch(() => undefined), SEND_MS);
    }, (error: Error) => {
      if (!alive) return;
      useApp.getState().toast('error', error.message);
      whenEnded.current();
    });
    return () => {
      alive = false;
      window.clearInterval(timer);
      void client.call('sim.stop').catch(() => undefined);
      useApp.setState({ simFrame: null, simGrab: null });
    };
  }, [on, run, velocity]);
}
