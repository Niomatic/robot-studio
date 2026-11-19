import { useState, type CSSProperties } from 'react';
import type { ResolvedSchematicAppearance, SchematicAvatarIcon } from '@core/schematicAppearance';
import { hardwareArtwork } from '@/features/wiring/hardwareArtwork';
import '@/features/wiring/hardwareAvatar.css';

interface HardwareAvatarProps { appearance: ResolvedSchematicAppearance; size?: number; className?: string }

/** The picture a kind is drawn with: the kinds told apart in the outline (brief 193) share the illustration of their family. */
const FAMILY: Partial<Record<SchematicAvatarIcon, SchematicAvatarIcon>> = { camera: 'sensor', power: 'module', radio: 'module', display: 'module' };

/** Decorative hardware art; the surrounding name provides its accessible label. */
export function HardwareAvatar({ appearance, size = 120, className = '' }: HardwareAvatarProps) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const icon = FAMILY[appearance.icon] ?? appearance.icon;
  const image = appearance.imageDataUrl || hardwareArtwork[icon];
  const accent = appearance.color ?? (['board', 'module', 'sensor', 'component'].includes(icon) ? '#2c8e79' : icon === 'battery' ? '#d6a75c' : '#65748a');
  return <span aria-hidden="true" className={`hardware-avatar ${appearance.color ? 'has-avatar-accent' : ''} ${className}`} style={{ width: size, height: size, '--avatar-accent': accent } as CSSProperties}>
    {image && image !== failedImage ? <img src={image} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailedImage(image)} /> : <svg viewBox="0 0 180 120" focusable="false"><HardwareGraphic icon={icon} /></svg>}
  </span>;
}

function HardwareGraphic({ icon }: { icon: SchematicAvatarIcon }) {
  return <>
    <ellipse cx={90} cy={106} rx={65} ry={8} fill="currentColor" opacity={0.07} />
    {icon === 'board' || icon === 'module' || icon === 'sensor' || icon === 'component' ? <>
      <path d="M12 28 145 12 172 30 40 49 12 39Z" fill="var(--avatar-accent)" />
      <path d="M40 49 172 30V81L40 104Z" fill="var(--avatar-accent)" />
      <path d="M40 49 172 30V81L40 104Z" fill="var(--avatar-shade)" opacity={0.2} />
      <path d="M12 28 40 49V104L12 81Z" fill="var(--avatar-accent)" />
      {[0, 1, 2].map((i) => <path key={i} d={`M${51 + i * 20} ${56 - i * 3}v20l18-3v12`} fill="none" stroke="var(--avatar-trace)" opacity={0.55} />)}
      <path d="m69 45 43-6 15 10-43 7Z" fill="var(--avatar-case-dark)" />
      <path d="m84 56 43-7v18l-43 8Z" fill="var(--avatar-case)" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <path key={i} d={`m${48 + i * 15} ${83 - i * 2.2} 7-1v9l-7 1Z`} fill="var(--avatar-gold)" />)}
      <path d="m139 43 21-3v17l-21 4Z" fill="var(--avatar-metal)" /><path d="m142 46 13-2v9l-13 3Z" fill="var(--avatar-case-dark)" />
      <circle cx={47} cy={57} r={3} fill="var(--avatar-metal)" /><circle cx={161} cy={37} r={3} fill="var(--avatar-metal)" />
      {icon === 'sensor' ? <><ellipse cx={110} cy={58} rx={20} ry={17} fill="var(--avatar-case-dark)" /><ellipse cx={110} cy={57} rx={11} ry={10} fill="var(--avatar-lens)" /><circle cx={107} cy={53} r={3} fill="var(--avatar-highlight)" opacity={0.7} /></> : icon === 'board' ? <><path d="m49 25 45-6 12 8-45 7Z" fill="var(--avatar-metal)" /><path d="m61 34 45-7v5l-45 7Z" fill="var(--avatar-metal-dark)" /></> : <path d="m51 65 19-3v13l-19 4Z" fill="var(--avatar-lens)" />}
    </> : icon === 'battery' ? <>
      <path d="m33 32 83-15 33 23-86 17Z" fill="var(--avatar-case)" /><path d="m63 57 86-17v45l-86 20Z" fill="var(--avatar-case-dark)" /><path d="m33 32 30 25v48L33 80Z" fill="var(--avatar-case)" />
      <path d="m72 61 59-12v25L72 87Z" fill="var(--avatar-accent)" /><path d="m76 67 48-10m-48 17 34-7" stroke="var(--avatar-case-dark)" strokeWidth={3} opacity={0.55} />
      <path d="M115 24c-3-28 23-19 20-3" fill="none" stroke="var(--avatar-red-wire)" strokeWidth={4} /><path d="M123 25c12-22 30-18 28-2" fill="none" stroke="var(--avatar-black-wire)" strokeWidth={4} /><path d="m134 18 13 1 1 10-13-1Z" fill="var(--avatar-case-dark)" />
    </> : icon === 'stepper' ? <>
      <path d="m47 23 76 12v68l-76-15Z" fill="var(--avatar-case-dark)" /><path d="m27 37 76 12 20-14-76-12Z" fill="var(--avatar-accent)" /><path d="m27 37 76 12v67L27 99Z" fill="var(--avatar-metal)" /><ellipse cx={64} cy={76} rx={19} ry={20} fill="var(--avatar-case)" /><path d="M64 69h46v12H64Z" fill="var(--avatar-highlight)" />
      {[[38, 51], [92, 59], [38, 90], [92, 101]].map(([x, y]) => <circle key={`${x}:${y}`} cx={x} cy={y} r={3} fill="var(--avatar-case-dark)" />)}
    </> : icon === 'servo' ? <>
      <path d="m48 31 58-12 28 18-60 13Z" fill="var(--avatar-accent)" /><path d="m74 50 60-13v57l-60 15Z" fill="var(--avatar-case-dark)" /><path d="m48 31 26 19v59L48 89Z" fill="var(--avatar-case)" /><path d="m38 48 21-5 25 16-23 5Zm59 47 37-9 17 10-40 10Z" fill="var(--avatar-accent)" />
      <ellipse cx={92} cy={30} rx={18} ry={10} fill="var(--avatar-metal)" /><path d="M91 16v27M65 30h53" stroke="var(--avatar-metal)" strokeWidth={9} strokeLinecap="round" />
      {[[-16, 0], [16, 0], [0, -8], [0, 8]].map(([x, y]) => <ellipse key={`${x}:${y}`} cx={92 + x} cy={30 + y} rx={2} ry={1.5} fill="var(--avatar-case-dark)" />)}<ellipse cx={92} cy={30} rx={6} ry={4} fill="var(--avatar-highlight)" /><path d="M134 67c21-6 25 13 42 6m-42 2c19-4 23 13 40 7m-40 1c17-2 21 13 38 8" fill="none" stroke="var(--avatar-gold)" strokeWidth={2} />
    </> : icon === 'bldc' ? <>
      <ellipse cx={86} cy={91} rx={41} ry={12} fill="var(--avatar-case-dark)" />
      <path d="M53 37v43c0 24 66 24 66 0V37Z" fill="var(--avatar-accent)" /><path d="M88 51v45c19-1 31-7 31-16V37Z" fill="var(--avatar-shade)" opacity={0.28} />
      <ellipse cx={86} cy={37} rx={33} ry={19} fill="var(--avatar-metal)" /><ellipse cx={86} cy={37} rx={24} ry={13} fill="var(--avatar-case-dark)" />
      {[58, 70, 84, 98, 110].map((x) => <path key={x} d={`M${x} 56v23`} stroke="var(--avatar-case-dark)" strokeWidth={5} strokeLinecap="round" />)}
      <path d="M81 14h10v24H81Z" fill="var(--avatar-highlight)" /><ellipse cx={86} cy={14} rx={5} ry={3} fill="var(--avatar-metal)" />
      <path d="M119 76c20-9 26 17 51 6" fill="none" stroke="var(--avatar-accent)" strokeWidth={3} /><path d="M119 82c18-6 27 17 49 8" fill="none" stroke="var(--avatar-gold)" strokeWidth={3} /><path d="M119 88c17-3 28 17 47 10" fill="none" stroke="var(--avatar-metal)" strokeWidth={3} />
    </> : <>
      <path d="M40 40h71v48H40Z" fill="var(--avatar-case)" /><ellipse cx={40} cy={64} rx={20} ry={24} fill="var(--avatar-case-dark)" /><ellipse cx={111} cy={64} rx={21} ry={24} fill="var(--avatar-metal)" /><ellipse cx={111} cy={64} rx={11} ry={13} fill="var(--avatar-metal-dark)" /><path d="M111 58h43v12h-43Z" fill="var(--avatar-metal)" /><ellipse cx={154} cy={64} rx={4} ry={6} fill="var(--avatar-highlight)" /><path d="M41 39c-2-24-24-18-22-1m27 3C62 16 78 22 78 39" fill="none" stroke="var(--avatar-accent)" strokeWidth={3} /><path d="M51 44h45M51 51h45M51 78h45" stroke="var(--avatar-metal)" strokeWidth={2} opacity={0.5} />
    </>}
  </>;
}
