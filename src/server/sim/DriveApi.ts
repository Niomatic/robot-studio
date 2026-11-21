import type { DriveFrame, DriveGrab, MotionRun } from '@core/drive';
import type { Mjcf } from '@core/mjcf';
import { openDrive, simulateMotion, simulateStand, type Drive, type StandReport } from './SimEngine';

/** One robot driven in the physics engine, as the server asks for it — in this thread or from a worker. */
export interface DriveApi {
  /** Puts the model on the ground, ready to be driven. A drive that was open is closed. */
  start(mjcf: Mjcf): Promise<DriveFrame>;
  /** Lets `seconds` pass with every joint asked to go to its target (degrees or mm); a joint without one holds its built pose. `grab`: a point held by the band (brief 198). With `motion` the frame also says how the robot moves (what a policy is fed). */
  advance(seconds: number, targets: Record<string, number>, grab?: DriveGrab | null, motion?: boolean, rates?: Record<string, number>): Promise<DriveFrame>;
  stop(): Promise<void>;
  /** Lets a model stand for a while under gravity and says how it fared (SimEngine.simulateStand). Its own model: a drive that is open is left alone. */
  stand(mjcf: Mjcf, seconds?: number): Promise<StandReport>;
  base(mjcf: Mjcf, targets: Record<string, number>, rates: Record<string, number>, seconds: number): Promise<MotionRun>;
}

let open: Drive | null = null;

export const localDrive: DriveApi = {
  async start(mjcf) {
    open?.close();
    open = await openDrive(mjcf);
    return open.advance(0, {});
  },
  async advance(seconds, targets, grab, motion, rates) {
    if (!open) throw new Error('The physics drive is not running.');
    return open.advance(seconds, targets, grab, motion, rates);
  },
  async stop() {
    open?.close();
    open = null;
  },
  stand: (mjcf, seconds) => simulateStand(mjcf, seconds),
  base: (mjcf, targets, rates, seconds) => simulateMotion(mjcf, () => targets, seconds, rates),
};
