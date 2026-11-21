import { useId } from 'react';
import './overviewRouteArt.css';

export type OverviewScene = 'vision' | 'sound' | 'board' | 'computer' | 'cloud' | 'api' | 'detection' | 'transcript';

const LEGS = [
  'M49 56 33 48 15 60 8 77', 'M54 48 43 32 28 33 22 44', 'M82 49 92 33 106 35 112 46',
  'M42 69 25 72 18 94 9 103', 'M61 77 48 89 52 106 46 113', 'M82 69 100 78 107 96 120 102',
];
const WAVE = [6, 12, 18, 10, 22, 30, 17, 11, 24, 18, 11, 7];

function Robot({ microphone }: { microphone?: boolean }) {
  return <>
    <ellipse className="ara-shadow" cx="64" cy="105" rx="58" ry="9" />
    {LEGS.map((path) => <path key={path} className="ara-leg-frame" d={path} />)}
    {LEGS.map((path) => <path key={path} className="ara-leg" d={path} />)}
    <path className="ara-joints" d="m32 48 1 .01m9-16 1 .01m48 1 1 .01m-68 39 1 .01m22 17 1 .01m51-11 1 .01" />
    <path className="ara-solid" d="M36 55 57 41 91 48 100 67 80 85 45 79 36 68Z" />
    <path className="ara-face" d="M36 55 57 41 91 48 96 60 77 73 42 66Z" />
    <path className="ara-tint" d="m52 55 13-8 17 5-11 8Z" />
    <path className="ara-wire" d="m45 62 31 6 12-7m-8 13v9" />
    <circle className="ara-light" cx="85" cy="60" r="2" />
    <rect className="ara-solid" x="84" y="64" width="17" height="12" rx="3" />
    {microphone
      ? <path className="ara-white" d="M89 70h7" strokeDasharray="1 2" />
      : <circle className="ara-light" cx="93" cy="70" r="2.7" />}
  </>;
}

function BoxFrame({ detected = false }: { detected?: boolean }) {
  return <>
    <rect className="ara-shadow" x="2" y="4" width="94" height="63" rx="7" />
    <rect className="ara-face" width="94" height="63" rx="7" />
    <path className="ara-faint" d="M5 44h84M13 60l24-16m44 16L57 44M10 39V20h74v19" />
    <path className="ara-tint" d="m26 28 20-9 23 9-20 10Z" />
    <path className="ara-face" d="m26 28 23 10v16L26 44Z" />
    <path className="ara-tint" d="m49 38 20-10v16L49 54Z" />
    <path className="ara-wire" d="m35 24 23 10v6M31 39l11 5m-11-2 7 3" />
    {detected ? <g className="ara-detect">
      <rect className="ara-detection" x="22" y="15" width="51" height="42" rx="2" />
      <rect className="ara-detect-label" x="22" y="8" width="25" height="10" rx="2" />
      <text className="ara-detect-caption" x="27" y="15">Box</text>
    </g> : <>
      <path className="ara-wire" d="M8 18v-9h9m60 0h9v9m0 28v9h-9m-60 0H8v-9" />
      <path className="ara-scan" d="M8 23h78" />
    </>}
  </>;
}

function Wave({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <path className="ara-faint" d="M-4 0h75" />
    {WAVE.map((height, index) => (
      <path key={index} className="ara-wave" d={`M${index * 6} ${-height / 2}v${height}`} style={{ animationDelay: `${index * 36}ms` }} />
    ))}
  </g>;
}

function Vision() {
  return <>
    <Robot />
    <path className="ara-faint" d="m101 66 19-21m-17 27 17 18" strokeDasharray="3 3" />
    <g transform="translate(119 31) scale(.87)"><BoxFrame /></g>
  </>;
}

function Sound() {
  return <>
    <Robot microphone />
    <path className="ara-faint" d="m103 70 14-15m-13 18 13 14" strokeDasharray="3 3" />
    <rect className="ara-shadow" x="120" y="31" width="80" height="68" rx="9" />
    <rect className="ara-face" x="119" y="26" width="80" height="68" rx="9" />
    <rect className="ara-tint" x="153" y="35" width="12" height="19" rx="6" />
    <path className="ara-wire" d="M150 48v2a9 9 0 0 0 18 0v-2m-9 11v5m-5 0h10" />
    <g transform="translate(128 77) scale(.92)"><Wave x={0} y={0} /></g>
  </>;
}

function Board() {
  return <>
    <rect className="ara-shadow" x="32" y="25" width="146" height="80" rx="12" />
    <rect className="ara-tint" x="32" y="19" width="146" height="80" rx="11" />
    <path className="ara-faint" d="M46 42h29l13 12m72-12h-27l-12 12M46 76h29l13-12m72 12h-27l-12-12m-62-32h77m-77 54h77" />
    <rect className="ara-solid" x="84" y="40" width="43" height="38" rx="5" />
    <rect className="ara-face" x="92" y="46" width="27" height="26" rx="4" />
    <path className="ara-wire" d="M96 36v4m10-4v4m10-4v4m-20 38v4m10-4v4m10-4v4M51 55h22m-22 6h22m-22 6h22m66-12h21m-21 6h21m-21 6h21" strokeDasharray="2 2" />
    <path className="ara-wire" d="m100 57 6-5 6 5v5l-6 4-6-4Z" />
    <circle className="ara-indicator" cx="105.5" cy="59" r="2.2" />
    {[44, 166].map((cx) => <g key={cx}>
      <circle className="ara-face" cx={cx} cy="30" r="3" />
      <circle className="ara-face" cx={cx} cy="88" r="3" />
    </g>)}
    <rect className="ara-solid" x="168" y="51" width="12" height="16" rx="2" />
  </>;
}

function Computer() {
  return <>
    <ellipse className="ara-shadow" cx="106" cy="106" rx="74" ry="7" />
    <path className="ara-tint" d="M95 81h22v18l10 3v4H85v-4l10-3Z" />
    <rect className="ara-solid" x="35" y="16" width="142" height="72" rx="8" />
    <rect className="ara-face" x="42" y="22" width="128" height="54" rx="4" />
    <rect className="ara-tint" x="53" y="33" width="47" height="34" rx="4" />
    <path className="ara-wire" d="m70 44-5 5 5 5m12-10 5 5-5 5m-4-11-4 12" />
    <path className="ara-faint" d="M108 37h48m-48 7h39m-39 7h48m-48 7h36m-36 7h27" />
    <circle className="ara-indicator" cx="154" cy="64" r="2.6" />
    <path className="ara-white" d="M101 82h10" />
  </>;
}

function Cloud() {
  return <>
    <ellipse className="ara-shadow" cx="105" cy="105" rx="69" ry="7" />
    <path className="ara-tint" d="M57 71a15 15 0 0 1-4-29 25 25 0 0 1 46-9 17 17 0 0 1 22 18 11 11 0 0 1-9 20Z" />
    <path className="ara-faint" d="M76 71v24h36m-27-48h18m-18 6h14m-24 8h17" />
    {[44, 64, 84].map((y) => <g key={y}>
      <rect className="ara-solid" x="105" y={y} width="65" height="16" rx="3" />
      <path className="ara-white" d={`M115 ${y + 6}h24m-24 4h16`} />
      <circle className="ara-indicator" cx="158" cy={y + 8} r="2" style={{ animationDelay: `${(y - 44) * 8}ms` }} />
    </g>)}
  </>;
}

function Api() {
  return <>
    <rect className="ara-shadow" x="33" y="26" width="147" height="77" rx="11" />
    <rect className="ara-face" x="30" y="21" width="147" height="77" rx="10" />
    <path className="ara-faint" d="M30 38h147" />
    <path className="ara-wire" d="M41 30h13" strokeDasharray="1 4" />
    <circle className="ara-indicator" cx="165" cy="30" r="2.4" />
    <rect className="ara-tint" x="44" y="47" width="108" height="36" rx="5" />
    <path className="ara-wire" d="M70 53h-6v8l-4 4 4 4v8h6m63-24h6v8l4 4-4 4v8h-6m-55-16h47m-47 8h34" />
    <circle className="ara-solid" cx="162" cy="79" r="13" />
    <path className="ara-white" d="M157 79h10m-5-5v10" />
  </>;
}

function Detection() {
  return <>
    <g transform="translate(22 22) scale(1.16)"><BoxFrame detected /></g>
    <path className="ara-faint" d="M133 63h11" strokeDasharray="2 2" />
    <rect className="ara-face" x="143" y="42" width="48" height="41" rx="8" />
    <circle className="ara-status" cx="167" cy="58" r="8" />
    <path className="ara-white" d="m163 58 3 3 5-6" />
    <path className="ara-faint" d="M154 73h26" />
  </>;
}

function Transcript() {
  return <>
    <rect className="ara-shadow" x="37" y="25" width="142" height="78" rx="11" />
    <rect className="ara-face" x="34" y="20" width="142" height="78" rx="10" />
    <Wave x={73} y={41} />
    <path className="ara-faint" d="M34 58h142" />
    <rect className="ara-tint" x="45" y="66" width="120" height="22" rx="5" />
    <path className="ara-wire" d="M54 73h9v6h-5l-2 2v-2h-2Z" />
    <text className="ara-caption" x="72" y="80">Move forward</text>
    <path className="ara-detection" d="m151 78 3 3 5-6" />
  </>;
}

const SCENES = { vision: Vision, sound: Sound, board: Board, computer: Computer, cloud: Cloud, api: Api, detection: Detection, transcript: Transcript };

export function OverviewRouteArt({ scene }: { scene: OverviewScene }) {
  const grid = useId();
  const Scene = SCENES[scene];
  return (
    <svg className="ai-route-art" data-scene={scene} viewBox="0 0 212 122" aria-hidden="true">
      <defs>
        <pattern id={grid} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".65" fill="currentColor" opacity=".2" />
        </pattern>
      </defs>
      <rect width="212" height="122" fill={`url(#${grid})`} />
      <path className="ara-faint" d="M8 14V8h6m184 0h6v6m0 94v6h-6m-184 0H8v-6" />
      <Scene />
    </svg>
  );
}
