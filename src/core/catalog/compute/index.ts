import type { ModuleDef } from '../../types';
import { AGX_ORIN } from './agxOrin';
import { ORIN_NANO } from './orinNano';
import { ORIN_NX } from './orinNx';
import { THOR } from './thor';
import { RASPBERRY_PI_5 } from './raspberryPi5';

/** The computers with a compute profile (brief 217, L1): AI developer kits and modules, a Pi 5 and its AI HATs. */
export const COMPUTE: ModuleDef[] = [...ORIN_NANO, ...ORIN_NX, ...AGX_ORIN, ...THOR, ...RASPBERRY_PI_5];
