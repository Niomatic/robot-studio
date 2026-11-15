import { Bluetooth, CircleStop, Cog, Globe, Link2, RadioTower, Usb, Waves, Wifi, Zap, type LucideIcon } from 'lucide-react';
import type { ConnectionKind, ControlAction } from '@core/types';

/** What a control does and how a command arrives, each as one icon — the same wherever controls are shown. */
export const ACTION_ICON: Record<ControlAction['kind'], LucideIcon> = { motion: Waves, joint: Cog, stop: CircleStop, command: Zap };
export const CONNECTION_ICON: Record<ConnectionKind, LucideIcon> = { wifi: Wifi, bluetooth: Bluetooth, usb: Usb, internet: Globe, radio: RadioTower, other: Link2 };
