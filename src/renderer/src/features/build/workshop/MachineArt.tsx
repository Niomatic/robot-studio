import type { ReactNode } from 'react';
import type { Shop } from '@core/shops';
import type { MachineKind } from '@core/workshop';
import './workshop.css';

/**
 * Pictures of the machines a robot's parts are made on (brief 203): a 3D printer, a laser cutter, a milling machine,
 * a lathe — and a press brake and a circuit board for the shops that have no machine of the workshop. Drawn, not
 * photographed: flat shapes in the theme's own colours (workshop.css, `ma-`), so they hold in both themes and at
 * any size. The one thing the machine works with — the part it prints, the beam, the cutter, the bar — in the accent.
 */
export type MachineArtKind = MachineKind | 'brake' | 'pcb' | 'other';

export const SHOP_ART: Record<Shop, MachineArtKind> = { '3d-print': 'printer', 'laser-cut': 'laser', 'cnc-mill': 'mill', 'cnc-turn': 'lathe', cnc: 'mill', 'sheet-metal': 'brake', pcb: 'pcb', other: 'other' };

export function MachineArt({ kind, size = 48, className }: { kind: MachineArtKind; size?: number; className?: string }) {
  return (
    <svg className={`ma ${className ?? ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {ART[kind]}
    </svg>
  );
}

const ART: Record<MachineArtKind, ReactNode> = {
  printer: (
    <>
      <rect className="ma-s" x="8" y="5" width="48" height="53" rx="4.5" />
      <rect className="ma-glass" x="13" y="10" width="38" height="34" rx="2" />
      <rect className="ma-d" x="13" y="15" width="38" height="2.4" rx="1" />
      <rect className="ma-s" x="27" y="12" width="10" height="10" rx="1.8" />
      <path className="ma-a" d="M30.4 22h3.2L32 25.2z" />
      <rect className="ma-a" x="22" y="31" width="20" height="8" rx="1" />
      <rect className="ma-a2" x="26" y="27.6" width="12" height="3.6" rx=".8" />
      <path className="ma-l" d="M22 33.7h20M22 36.4h20" />
      <rect className="ma-d" x="16" y="39" width="32" height="2.6" rx="1" />
      <path className="ma-e" d="M8 48h48" />
      <rect className="ma-scr" x="13" y="51" width="12" height="4" rx="1" />
      <circle className="ma-d" cx="48" cy="53" r="2" />
    </>
  ),
  laser: (
    <>
      <path className="ma-s" d="M9.5 29 13.6 11.4Q14.1 9 16.5 9h31q2.4 0 2.9 2.4L54.5 29z" />
      <path className="ma-glass" d="M14.6 27 17.6 13h28.8l3 14z" />
      <rect className="ma-d" x="18" y="15.4" width="28" height="2" rx="1" />
      <rect className="ma-s" x="30" y="13.6" width="6.4" height="5.6" rx="1.2" />
      <path className="ma-beam-glow" d="M33.2 19.4V25" />
      <path className="ma-beam" d="M33.2 19.4V25" />
      <rect className="ma-sheet" x="17" y="25" width="30" height="2" rx=".5" />
      <circle className="ma-a" cx="33.2" cy="25" r="1.6" />
      <rect className="ma-s" x="6" y="29" width="52" height="21" rx="3.5" />
      <path className="ma-e" d="M12 37h14M12 40.5h14M12 44h14" />
      <rect className="ma-scr" x="40" y="35" width="12" height="4" rx="1" />
      <circle className="ma-a" cx="49" cy="44" r="1.8" />
      <rect className="ma-d" x="10" y="50" width="7" height="3" rx="1" />
      <rect className="ma-d" x="47" y="50" width="7" height="3" rx="1" />
    </>
  ),
  mill: (
    <>
      <rect className="ma-s" x="40" y="6" width="13" height="47" rx="2.2" />
      <path className="ma-e" d="M43.5 12v34" />
      <rect className="ma-s" x="15" y="9" width="31" height="13" rx="2.8" />
      <circle className="ma-scr" cx="21" cy="15.5" r="2.2" />
      <rect className="ma-d" x="24" y="22" width="9" height="5.5" rx="1.2" />
      <rect className="ma-a" x="27.1" y="27.5" width="2.8" height="7.5" rx=".6" />
      <path className="ma-l" d="M27.1 29.5l2.8 1.4M27.1 32l2.8 1.4" />
      <path className="ma-s" d="M14 44v-6.5h24V44z" />
      <rect className="ma-glass" x="22" y="37.5" width="11" height="2.6" rx=".6" />
      <circle className="ma-a2" cx="35.5" cy="34.6" r=".9" />
      <circle className="ma-a2" cx="37.6" cy="32.4" r=".65" />
      <rect className="ma-d" x="8" y="44" width="41" height="4.2" rx="1" />
      <rect className="ma-s" x="6" y="51" width="52" height="7" rx="1.8" />
    </>
  ),
  lathe: (
    <>
      <rect className="ma-d" x="10" y="46" width="5.5" height="10" rx="1" />
      <rect className="ma-d" x="48.5" y="46" width="5.5" height="10" rx="1" />
      <rect className="ma-s" x="4.5" y="40" width="55" height="7" rx="1.8" />
      <rect className="ma-s" x="5.5" y="17" width="15" height="23" rx="2.4" />
      <circle className="ma-scr" cx="13" cy="24" r="2.4" />
      <path className="ma-e" d="M9 33h8M9 36h8" />
      <rect className="ma-d" x="20.5" y="21.5" width="5" height="17" rx="1.6" />
      <rect className="ma-a" x="25.5" y="26.6" width="12" height="6.8" rx=".8" />
      <rect className="ma-a2" x="37.5" y="27.8" width="9.6" height="4.4" rx=".6" />
      <path className="ma-l" d="M29.5 26.6v6.8M33.5 26.6v6.8" />
      <path className="ma-d" d="M49 28.4 46.6 30 49 31.6z" />
      <rect className="ma-s" x="49" y="23.5" width="9.5" height="16.5" rx="2.2" />
      <rect className="ma-s" x="32.5" y="35.4" width="9" height="4.6" rx="1" />
      <path className="ma-d" d="M35 35.4 37 32.6 39 35.4z" />
    </>
  ),
  brake: (
    <>
      <rect className="ma-d" x="8" y="18" width="4.5" height="24" rx="1" />
      <rect className="ma-d" x="51.5" y="18" width="4.5" height="24" rx="1" />
      <rect className="ma-s" x="6" y="7" width="52" height="12" rx="2.6" />
      <path className="ma-e" d="M12 13h40" />
      <path className="ma-s" d="M23 19h18l-9 9.6z" />
      <path className="ma-sheet-bent" d="M9 32.5 32 39.5 55 32.5" />
      <rect className="ma-s" x="6" y="41" width="52" height="11" rx="2.6" />
      <path className="ma-glass" d="M25 41h14l-7 6.4z" />
      <rect className="ma-d" x="10" y="52" width="7" height="4" rx="1" />
      <rect className="ma-d" x="47" y="52" width="7" height="4" rx="1" />
    </>
  ),
  pcb: (
    <>
      <rect className="ma-board" x="7" y="11" width="50" height="42" rx="3.5" />
      <path className="ma-trace" d="M14 21h11l6 6h9M14 44h13l5-5h4M44 21v-3" />
      <circle className="ma-pad" cx="14" cy="21" r="2" />
      <circle className="ma-pad" cx="14" cy="44" r="2" />
      <circle className="ma-pad" cx="44" cy="17" r="2" />
      <rect className="ma-d" x="36" y="25" width="13" height="13" rx="1.4" />
      <path className="ma-e" d="M38 25v-2.4M42.5 25v-2.4M47 25v-2.4M38 38v2.4M42.5 38v2.4M47 38v2.4" />
      <circle className="ma-hole" cx="11.5" cy="15.5" r="1.6" />
      <circle className="ma-hole" cx="52.5" cy="15.5" r="1.6" />
      <circle className="ma-hole" cx="11.5" cy="48.5" r="1.6" />
      <circle className="ma-hole" cx="52.5" cy="48.5" r="1.6" />
    </>
  ),
  other: (
    <>
      <rect className="ma-s" x="8" y="8" width="48" height="48" rx="8" />
      <path className="ma-wrench" d="M38.5 17.5a8 8 0 0 0-9.8 10.2L18.3 38.1a3 3 0 0 0 4.2 4.2l10.4-10.4a8 8 0 0 0 10.2-9.8l-4.6 4.6-4.1-.9-.9-4.1z" />
    </>
  ),
};
