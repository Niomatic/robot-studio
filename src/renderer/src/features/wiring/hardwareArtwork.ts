import type { SchematicAvatarIcon } from '@core/schematicAppearance';
import board from '@/assets/hardware-v6/board-v1.webp';
import module from '@/assets/hardware-v6/module-v1.webp';
import battery from '@/assets/hardware-v6/battery-v1.webp';
import servo from '@/assets/hardware-v6/servo-v1.webp';
import dc from '@/assets/hardware-v6/dc-v1.webp';
import stepper from '@/assets/hardware-v6/stepper-v1.webp';
import bldc from '@/assets/hardware-v6/bldc-v1.webp';
import sensor from '@/assets/hardware-v6/sensor-v1.webp';

/** Generated family illustrations identify hardware; project pins/geometry remain authoritative. */
export const hardwareArtwork: Partial<Record<SchematicAvatarIcon, string>> = { board, module, battery, servo, 'dc-motor': dc, stepper, bldc, sensor };
