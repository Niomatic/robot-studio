import { BatteryMedium, Camera, Cog, Component, Cpu, Monitor, Package, Radar, RadioTower, Zap, type LucideProps } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { SchematicAvatarIcon } from '@core/schematicAppearance';

/** What each kind is called, wherever a person picks or reads one. */
export const PART_KIND_LABEL: Record<SchematicAvatarIcon, string> = {
  board: 'Control board', module: 'Module', sensor: 'Sensor', camera: 'Camera', component: 'Component', power: 'Power supply', radio: 'Radio, antenna',
  display: 'Display', motor: 'Motor', 'dc-motor': 'DC motor', bldc: 'Brushless motor', stepper: 'Stepper motor', servo: 'Servo', battery: 'Battery',
};

/** A motor kind the icon set has no picture of, drawn in its style: 24 units, a 2-unit round stroke in the current colour. */
const drawn = (paths: ReactNode) =>
  function Drawn({ size = 24, ...rest }: LucideProps) {
    return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...rest}>{paths}</svg>;
  };

/** A hobby servo from the side: its body, its mounting ears, the output spline and its horn. */
const Servo = drawn(<><rect x="5" y="9" width="14" height="11" rx="1.5" /><path d="M2 12h3M19 12h3M9 9V6M5 5h8" /></>);
/** A NEMA stepper's face: square, its round boss and a bolt hole in each corner. */
const Stepper = drawn(<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="12" cy="12" r="4" /><path d="M7 7h.01M17 7h.01M7 17h.01M17 17h.01" /></>);
/** A brushed DC motor: its can, its end cap and the shaft out of its face. */
const DcMotor = drawn(<><rect x="2" y="7" width="14" height="10" rx="2" /><path d="M6 7v10M16 12h6" /></>);
/** An outrunner seen from above: the bell, the shaft, and the bolts of its mount. */
const Brushless = drawn(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" /><path d="M12 5.5h.01M12 18.5h.01M5.5 12h.01M18.5 12h.01" /></>);

const ICONS: Record<SchematicAvatarIcon, (props: LucideProps) => ReactNode> = {
  board: Cpu, module: Package, sensor: Radar, camera: Camera, component: Component, power: Zap, radio: RadioTower, display: Monitor,
  motor: Cog, 'dc-motor': DcMotor, bldc: Brushless, stepper: Stepper, servo: Servo, battery: BatteryMedium,
};

/**
 * The small picture of a kind of hardware (brief 193): what tells a servo from a battery, a camera or a power supply in the
 * robot's outline and its menus. It is the kind the part's avatar on the schematic shows, so a person or an agent sets it once.
 */
export function PartKindIcon({ kind, size = 14, color, className }: { kind: SchematicAvatarIcon; size?: number; color?: string; className?: string }) {
  const Icon = ICONS[kind];
  return <Icon size={size} className={className} style={{ flex: 'none', ...(color ? { color } : {}) } as CSSProperties} aria-label={PART_KIND_LABEL[kind]} />;
}
