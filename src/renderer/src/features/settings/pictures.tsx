import type { ReactNode } from 'react';
import { NET_NAME_PX } from '@core/settings';
import type { Theme } from '@core/types';

/**
 * Small drawings that say what a choice does before it is read (brief 180): a sheet with all its pins or the connected
 * ones, a wire with square or slanted corners, a ruler in mm or mil. Drawn in the theme's own colours (settings.css:
 * .pic and its classes), except the picture of a theme, which shows that theme whatever the window is in.
 */
const Pic = ({ children, label }: { children: ReactNode; label: string }) => (
  <svg className="pic" viewBox="0 0 120 72" role="img" aria-label={label}>
    {children}
  </svg>
);

/** A window of the studio in one theme: its bar, its outline, the robot in the middle. */
export function ThemePicture({ theme }: { theme: Theme }) {
  return (
    <svg className={`pic theme-pic ${theme}`} viewBox="0 0 120 72" role="img" aria-label={`The ${theme} window`}>
      <rect className="tp-bg" x="0" y="0" width="120" height="72" rx="5" />
      <rect className="tp-panel" x="0" y="0" width="120" height="11" rx="5" />
      <rect className="tp-panel" x="0" y="6" width="120" height="5" />
      <circle className="tp-accent" cx="7" cy="5.5" r="2.4" />
      <rect className="tp-tab" x="16" y="3.5" width="12" height="4" rx="1.5" />
      <rect className="tp-dim" x="31" y="3.5" width="12" height="4" rx="1.5" />
      <rect className="tp-dim" x="46" y="3.5" width="12" height="4" rx="1.5" />
      <rect className="tp-panel" x="5" y="16" width="27" height="50" rx="3" />
      {[22, 29, 36, 43].map((y, i) => <rect key={y} className={i === 1 ? 'tp-accent' : 'tp-dim'} x="9" y={y} width={i === 1 ? 17 : 19} height="3" rx="1.5" />)}
      <g className="tp-robot">
        <rect x="58" y="34" width="34" height="10" rx="2" />
        <path d="M60 44 52 58M90 44 98 58M75 44 75 60" />
      </g>
      <rect className="tp-panel" x="52" y="62" width="44" height="6" rx="3" />
    </svg>
  );
}

/** What is shown first when the app starts: the project, or Home. */
export function StartPicture({ start }: { start: 'project' | 'home' }) {
  return (
    <Pic label={start === 'home' ? 'The Home page' : 'The project'}>
      <rect className="p-paper" x="4" y="4" width="112" height="64" rx="4" />
      {start === 'project' ? (
        <>
          <rect className="p-card" x="9" y="9" width="24" height="54" rx="2" />
          {[15, 21, 27, 33].map((y) => <rect key={y} className="p-fill" x="12" y={y} width="17" height="2.4" rx="1" />)}
          <g className="p-on">
            <rect x="52" y="28" width="36" height="12" rx="2" />
            <path d="M55 40 46 56M85 40 94 56M70 40 70 58" />
          </g>
        </>
      ) : (
        <>
          <rect className="p-accent-fill" x="12" y="12" width="9" height="9" rx="2.5" />
          <rect className="p-fill" x="25" y="13" width="34" height="3" rx="1.5" />
          <rect className="p-fill" x="25" y="18.5" width="22" height="2" rx="1" />
          {[12, 41, 70].map((x) => <rect key={x} className="p-card" x={x} y="30" width="25" height="30" rx="2.5" />)}
          {[12, 41, 70].map((x) => <rect key={`t${x}`} className="p-fill" x={x + 3} y="53" width="15" height="2.5" rx="1" />)}
          <rect className="p-card" x="99" y="30" width="10" height="30" rx="2.5" />
        </>
      )}
    </Pic>
  );
}

/** A mouse whose wheel turns forward, and what that does. */
export function WheelPicture({ zoom }: { zoom: 'in' | 'out' }) {
  return (
    <Pic label={zoom === 'in' ? 'The wheel forward zooms in' : 'The wheel forward zooms out'}>
      <rect className="p-line" x="22" y="10" width="28" height="48" rx="14" />
      <path className="p-line" d="M36 10V30M22 30H50" />
      <rect className="p-accent-fill" x="33.5" y="16" width="5" height="9" rx="2.5" />
      <path className="p-on" d="M36 7 36 1M33 4 36 1 39 4" />
      <path className="p-faint" d="M58 34H66M63 31 66 34 63 37" />
      <circle className="p-line" cx="88" cy="32" r="13" />
      <path className="p-line" d="M97.5 41.5 106 50" />
      <path className="p-on" d={zoom === 'in' ? 'M82 32H94M88 26V38' : 'M82 32H94'} />
    </Pic>
  );
}

/** How far a snap step goes: ticks a step apart on a ruler, or on an arc. */
export function SnapPicture({ kind, step }: { kind: 'move' | 'turn' | 'joint'; step: number }) {
  if (kind === 'move') {
    // 1 mm is drawn 6 units wide; the ruler shows as many steps as fit.
    const unit = Math.max(2.2, Math.min(24, step * 6));
    const ticks = Math.floor(100 / unit);
    return (
      <Pic label={`Steps of ${step} mm`}>
        <path className="p-line" d={`M10 50H110`} />
        {Array.from({ length: ticks + 1 }, (_, i) => <path key={i} className={i % 5 === 0 ? 'p-line' : 'p-faint'} d={`M${10 + i * unit} 50V${i % 5 === 0 ? 41 : 45}`} />)}
        <rect className="p-card" x={10 + unit * 2 - 8} y="22" width="16" height="13" rx="2" />
        <rect className="p-on-fill" x={10 + unit * 3 - 8} y="22" width="16" height="13" rx="2" />
        <path className="p-on" d={`M${10 + unit * 2} 16H${10 + unit * 3}M${10 + unit * 3 - 3} 13 ${10 + unit * 3} 16 ${10 + unit * 3 - 3} 19`} />
      </Pic>
    );
  }
  // An arc of 90° from the right; ticks every step (at most 45 of them).
  const count = Math.min(45, Math.floor(90 / step));
  const r = 46, cx = 20, cy = 62;
  const at = (deg: number, rr: number) => `${cx + rr * Math.cos((deg * Math.PI) / 180)} ${cy - rr * Math.sin((deg * Math.PI) / 180)}`;
  const first = Math.min(90, step);
  return (
    <Pic label={`Steps of ${step}°`}>
      <path className="p-faint" d={`M${at(0, r)} A${r} ${r} 0 0 0 ${at(90, r)}`} />
      {Array.from({ length: count + 1 }, (_, i) => <path key={i} className={i === 0 || i === 1 ? 'p-line' : 'p-faint'} d={`M${at(i * step, r - 5)}L${at(i * step, r)}`} />)}
      {kind === 'joint' ? (
        <>
          <path className="p-line thick" d={`M${at(0, 0)}L${at(0, r - 9)}`} />
          <path className="p-on thick" d={`M${at(0, 0)}L${at(first, r - 9)}`} />
          <circle className="p-card" cx={cx} cy={cy} r="5" />
        </>
      ) : (
        <>
          <path className="p-line" d={`M${at(0, 0)}L${at(0, r - 9)}`} />
          <rect className="p-on-fill" x="-6" y="-4" width="12" height="8" rx="1.5" transform={`translate(${at(first, r - 15).replace(' ', ',')}) rotate(${-first})`} />
        </>
      )}
      <path className="p-on" d={`M${at(0, 18)} A18 18 0 0 0 ${at(first, 18)}`} />
    </Pic>
  );
}

/** A unit on a sheet with every pin, or with only the pins on a net. */
export function PinsPicture({ pins }: { pins: 'all' | 'connected' }) {
  const all = pins === 'all';
  const ys = all ? [20, 30, 40, 50] : [26, 40];
  return (
    <Pic label={all ? 'Every pin shown' : 'Only connected pins'}>
      <rect className="p-card" x="40" y={all ? 12 : 18} width="40" height={all ? 46 : 32} rx="2" />
      {ys.map((y, i) => {
        const wired = !all || i % 2 === 0;
        return (
          <g key={y}>
            <path className="p-line" d={`M32 ${y}H40M80 ${y}H88`} />
            {wired ? <path className="p-on" d={`M8 ${y}H32M88 ${y}H112`} /> : <><circle className="p-dot" cx="32" cy={y} r="2" /><circle className="p-dot" cx="88" cy={y} r="2" /></>}
          </g>
        );
      })}
    </Pic>
  );
}

/** A wire drawn between two pins, with square or 45° corners. */
export function CornersPicture({ corners }: { corners: 'square' | 'diagonal' }) {
  return (
    <Pic label={corners === 'square' ? 'Square corners' : '45° corners'}>
      <rect className="p-card" x="6" y="10" width="20" height="20" rx="2" />
      <rect className="p-card" x="94" y="42" width="20" height="20" rx="2" />
      <path className="p-on thick" d={corners === 'square' ? 'M26 20H60V52H94' : 'M26 20H46L78 52H94'} />
      <circle className="p-dot" cx="26" cy="20" r="2.2" />
      <circle className="p-dot" cx="94" cy="52" r="2.2" />
    </Pic>
  );
}

const RULER: Record<'mm' | 'mil' | 'in', { major: string[]; minor: number }> = {
  mm: { major: ['0', '1', '2', '3'], minor: 10 },
  mil: { major: ['0', '50', '100', '150'], minor: 5 },
  in: { major: ['0', '0.1', '0.2', '0.3'], minor: 10 },
};

/** A ruler marked in the board's units. */
export function UnitsPicture({ units }: { units: 'mm' | 'mil' | 'in' }) {
  const { major, minor } = RULER[units];
  const span = 30;
  return (
    <Pic label={`A ruler in ${units}`}>
      <rect className="p-card" x="8" y="22" width="104" height="28" rx="2" />
      {major.map((label, i) => (
        <g key={label}>
          <path className="p-line" d={`M${14 + i * span} 22V36`} />
          <text className="p-text" x={14 + i * span} y="46" textAnchor="middle">{label}</text>
          {i < major.length - 1 && Array.from({ length: minor - 1 }, (_, j) => <path key={j} className="p-faint" d={`M${14 + i * span + ((j + 1) * span) / minor} 22V${j + 1 === minor / 2 ? 31 : 28}`} />)}
        </g>
      ))}
      <text className="p-unit" x="108" y="16" textAnchor="end">{units}</text>
    </Pic>
  );
}

/** A copper pour as the board shows it: hatched and out of date until rebuilt, or filled again at once. */
export function RegionsPicture({ regions }: { regions: 'manual' | 'auto' }) {
  const stale = regions === 'manual';
  return (
    <Pic label={stale ? 'Rebuilt when asked' : 'Rebuilt after every change'}>
      <defs>
        <pattern id={`hatch-${regions}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path className="p-copper-line" d="M0 0V5" />
        </pattern>
      </defs>
      <rect className={stale ? 'p-copper-stale' : 'p-copper'} x="8" y="8" width="104" height="56" rx="3" fill={stale ? `url(#hatch-${regions})` : undefined} />
      <path className="p-track-gap" d="M8 36H70V64" />
      <path className="p-track" d="M8 36H70V64" />
      {stale ? (
        <g>
          <rect className="p-badge" x="74" y="12" width="34" height="11" rx="5.5" />
          <text className="p-badge-text" x="91" y="20" textAnchor="middle">Rebuild</text>
        </g>
      ) : (
        <circle className="p-ok" cx="100" cy="17" r="4" />
      )}
    </Pic>
  );
}

/** One pad at three zoom levels: the ones big enough for the setting get their net written on them. */
export function NetNamesPicture({ when }: { when: 'off' | 'early' | 'readable' | 'late' }) {
  // The three pads stand for names of about 6, 8 and 12 px on screen.
  const pads = [{ x: 22, r: 9, px: 6 }, { x: 54, r: 13, px: 8 }, { x: 94, r: 19, px: 12 }];
  return (
    <Pic label={when === 'off' ? 'Never written' : `Written from ${NET_NAME_PX[when]} px`}>
      {pads.map((pad) => (
        <g key={pad.x}>
          <circle className="p-pad" cx={pad.x} cy="36" r={pad.r} />
          {pad.px >= NET_NAME_PX[when] && <text className="p-net" x={pad.x} y="36" fontSize={pad.r * 0.62} dy=".35em" textAnchor="middle">GND</text>}
        </g>
      ))}
    </Pic>
  );
}

/** The folders a build writes, inside the folder of the setting. */
export function BuildFolderPicture({ folder, robot }: { folder: string; robot: string }) {
  const rows: [number, string, boolean][] = [[0, folder, false], [1, robot, true], [2, '1-buy', false], [2, '2-make', false], [2, '3-program', false], [2, '4-assemble', false], [2, '5-apps', false]];
  return (
    <div className="folder-pic" aria-label="What the build writes">
      {rows.map(([depth, name, on], i) => (
        <div key={i} className={`folder-row ${on ? 'on' : ''}`} style={{ paddingLeft: depth * 18 }}>
          <svg viewBox="0 0 16 16" aria-hidden>
            <path d="M1.5 4.2c0-.7.5-1.2 1.2-1.2h3.4l1.5 1.6h5.7c.7 0 1.2.5 1.2 1.2v6.8c0 .7-.5 1.2-1.2 1.2H2.7c-.7 0-1.2-.5-1.2-1.2Z" />
          </svg>
          <span title={name}>{name}</span>
        </div>
      ))}
    </div>
  );
}
