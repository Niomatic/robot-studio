import type { DriveFrame } from '@core/drive';
import type { Mjcf } from '@core/mjcf';
import { openDrive, type Drive } from './SimEngine';

/** One robot driven in the physics engine, as the server asks for it — in this thread or from a worker. */
export interface DriveApi {
  /** Puts the model on the ground, ready to be driven. A drive that was open is closed. */
  start(mjcf: Mjcf): Promise<DriveFrame>;
  /** Lets `seconds` pass with every joint asked to go to its target (degrees or mm); a joint without one holds its built pose. */
  advance(seconds: number, targets: Record<string, number>): Promise<DriveFrame>;
  stop(): Promise<void>;
}

let open: Drive | null = null;

export const localDrive: DriveApi = {
  async start(mjcf) {
    open?.close();
    open = await openDrive(mjcf);
    return open.advance(0, {});
  },
  async advance(seconds, targets) {
    if (!open) throw new Error('The physics drive is not running.');
    return open.advance(seconds, targets);
  },
  async stop() {
    open?.close();
    open = null;
  },
};
