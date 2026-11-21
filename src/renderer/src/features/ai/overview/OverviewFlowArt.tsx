import { useId } from 'react';
import type { OverviewInput } from './OverviewFlow';
import type { OverviewRouteId } from './overviewRoutes';

type FlowArtProps =
  | { kind: OverviewInput | OverviewRouteId }
  | { kind: 'result'; input: OverviewInput };

const soundBars = [6, 11, 19, 12, 24, 30, 17, 11, 22, 13, 7];
const robotLegs = [
  'M54 57 34 45 14 57 8 79',
  'M62 48 48 32 30 33 24 45',
  'M90 51 100 32 115 34 122 47',
  'M49 69 25 72 18 97 8 103',
  'M69 76 54 91 58 108 48 113',
  'M93 70 112 80 118 100 131 104',
];
const robotJoints = [[34, 45], [48, 32], [100, 32], [25, 72], [54, 91], [112, 80]];

function Robot({ voice }: { voice: boolean }) {
  return (
    <>
      <ellipse className="af-shadow" cx="66" cy="103" rx="61" ry="10" />
      {robotLegs.map((path) => <path key={path} className="af-leg-outer" d={path} />)}
      {robotLegs.map((path) => <path key={path} className="af-leg-inner" d={path} />)}
      {robotJoints.map(([cx, cy]) => (
        <circle key={cx} className="af-joint" cx={cx} cy={cy} r="4.5" />
      ))}
      <path className="af-solid" d="M43 55 65 41 99 48 107 68 86 86 52 79 42 68Z" />
      <path className="af-face" d="M43 55 65 41 99 48 103 60 83 74 50 67Z" />
      <path className="af-rule" d="m59 54 11-7 21 5m-36 9 30 6 10-7M86 74v10" />
      <path className="af-tint" d="m60 55 12-7 17 4-10 8Z" />
      <circle className="af-led" cx="89" cy="62" r="2.1" />
      <path className="af-rule" d="m102 59 24 4h13" strokeDasharray="3 3" />
      <rect className="af-solid" x="91" y="68" width="16" height="11" rx="3" />
      {voice
        ? <path className="af-white" d="M96 73.5h6" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 2" />
        : <circle className="af-led" cx="99" cy="73.5" r="2.4" />}
    </>
  );
}

function Sensor({ input }: { input: OverviewInput }) {
  return (
    <>
      <Robot voice={input === 'voice'} />
      <rect className="af-shadow" x="139" y="30" width="62" height="73" rx="11" />
      <rect className="af-face" x="138" y="25" width="62" height="73" rx="11" />
      {input === 'voice' ? (
        <>
          <rect className="af-tint" x="163" y="37" width="13" height="19" rx="6.5" />
          <path className="af-rule" d="M159 50v1a10.5 10.5 0 0 0 21 0v-1m-10.5 11v6m-5 0h10" />
          <path className="af-guide" d="M145 81h48" />
          {soundBars.map((height, index) => (
            <line key={index} className="af-sound" x1={149 + index * 4} x2={149 + index * 4}
              y1={81 - height / 3} y2={81 + height / 3} style={{ animationDelay: `-${index * 90}ms` }} />
          ))}
        </>
      ) : (
        <>
          <path className="af-rule" d="M148 48v-9h9m24 0h9v9m0 24v9h-9m-24 0h-9v-9" />
          <rect className="af-tint" x="160" y="46" width="18" height="28" rx="5" />
          <circle className="af-guide" cx="169" cy="53" r="2.3" />
          <circle className="af-guide" cx="169" cy="60" r="2.3" />
          <circle className="af-green" cx="169" cy="67" r="2.8" />
          <path className="af-scan" d="M147 51h44" />
        </>
      )}
    </>
  );
}

function Board() {
  return (
    <>
      <rect className="af-shadow" x="38" y="28" width="136" height="77" rx="12" />
      <rect className="af-tint" x="38" y="21" width="136" height="77" rx="11" />
      <path className="af-guide" d="M54 41h26l12 12m61-12h-21l-12 12m-66 24h26l12-12m61 12h-21l-12-12" />
      <rect className="af-solid" x="87" y="42" width="38" height="34" rx="4" />
      <rect className="af-face" x="96" y="48" width="20" height="22" rx="3" />
      <path className="af-rule" d="M98 39v3m8-3v3m8-3v3m-16 34v3m8-3v3m8-3v3" />
      {[51, 161].map((cx) => (
        <g key={cx}>
          <circle className="af-face" cx={cx} cy="33" r="3" />
          <circle className="af-face" cx={cx} cy="86" r="3" />
        </g>
      ))}
      <path className="af-rule" d="M57 58h19m-19 5h19m59-5h18m-18 5h18" strokeDasharray="2 3" />
      <circle className="af-pulse af-green" cx="153" cy="77" r="3" />
      <circle className="af-led" cx="106" cy="59" r="3" />
    </>
  );
}

function Computer() {
  return (
    <>
      <ellipse className="af-shadow" cx="108" cy="102" rx="71" ry="8" />
      <path className="af-tint" d="M93 82h26v15l10 3v4H83v-4l10-3Z" />
      <rect className="af-solid" x="43" y="22" width="126" height="67" rx="8" />
      <rect className="af-face" x="49" y="28" width="114" height="51" rx="3" />
      <rect className="af-tint" x="60" y="37" width="45" height="33" rx="3" />
      <path className="af-rule" d="m77 48-5 5 5 5m11-10 5 5-5 5m-4-11-3 12" />
      <path className="af-guide" d="M114 41h33m-33 7h22m-22 7h33m-33 7h17" />
      <circle className="af-pulse af-green" cx="150" cy="66" r="3" />
      <path className="af-white" d="M100 84h12" strokeWidth="1.6" strokeLinecap="round" />
    </>
  );
}

function Cloud() {
  return (
    <>
      <ellipse className="af-shadow" cx="107" cy="104" rx="67" ry="7" />
      <path className="af-tint" d="M62 71a15 15 0 0 1-4-29 25 25 0 0 1 46-9 17 17 0 0 1 22 18 11 11 0 0 1-9 20Z" />
      <path className="af-guide" d="M82 71v22h40m-30-46h14m-14 6h19" />
      {[48, 66, 84].map((y) => (
        <g key={y}>
          <rect className="af-solid" x="109" y={y} width="58" height="14" rx="3" />
          <path className="af-white" d={`M119 ${y + 7}h21`} strokeWidth="1.4" strokeLinecap="round" />
          <circle className="af-pulse af-green" cx="156" cy={y + 7} r="2" />
        </g>
      ))}
    </>
  );
}

function Provider() {
  return (
    <>
      <rect className="af-shadow" x="44" y="29" width="128" height="73" rx="12" />
      <rect className="af-face" x="40" y="22" width="127" height="72" rx="9" />
      <path className="af-guide" d="M40 38h127" />
      <path className="af-rule" d="M50 30h10" strokeDasharray="1 4" />
      <rect className="af-tint" x="52" y="48" width="92" height="35" rx="5" />
      <path className="af-rule" d="M77 54h-5v7l-3 4 3 4v7h5m42-22h5v7l3 4-3 4v7h-5m-34-15h25m-25 8h16" />
      <circle className="af-solid" cx="158" cy="77" r="13" />
      <path className="af-white" d="M153 77h10m-5-5v10" strokeWidth="1.3" strokeLinecap="round" />
      <circle className="af-pulse af-green" cx="155" cy="30" r="2.4" />
    </>
  );
}

function Result({ input }: { input: OverviewInput }) {
  return (
    <>
      <rect className="af-shadow" x="43" y="32" width="123" height="64" rx="11" />
      <rect className="af-face" x="38" y="25" width="136" height="69" rx="9" />
      <path className="af-guide" d="M38 41h136" />
      <circle className="af-pulse af-green" cx="49" cy="33" r="2.6" />
      <path className="af-guide" d="M58 33h21m-29 50h67" />
      <rect className="af-tint" x="50" y="51" width="112" height="24" rx="5" />
      {input === 'voice' ? (
        <>
          <path className="af-rule" d="M57 57h9v7h-5l-3 3v-3h-1Z" />
          <text className="af-caption" x="75" y="67">Turn left</text>
        </>
      ) : (
        <>
          <circle className="af-green" cx="61" cy="63" r="4" />
          <text className="af-caption" x="73" y="67">Green light</text>
        </>
      )}
      <path className="af-rule" d="m150 63 3 3 4-6" />
    </>
  );
}

export function OverviewFlowArt(props: FlowArtProps) {
  const dots = useId();
  const { kind } = props;
  const runtimeArt = { onboard: <Board />, computer: <Computer />, cloud: <Cloud />, api: <Provider /> };
  return (
    <svg className="ai-overview-flow-art" data-overview-art={kind} aria-hidden="true" viewBox="0 0 212 122">
      <defs>
        <pattern id={dots} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".8" fill="currentColor" opacity=".23" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="212" height="122" fill={`url(#${dots})`} />
      <path className="af-guide" d="M11 18v-7h7m176 0h7v7m0 86v7h-7m-176 0h-7v-7" />
      {kind === 'vision' || kind === 'voice'
        ? <Sensor input={kind} />
        : kind === 'result' ? <Result input={props.input} /> : runtimeArt[kind]}
    </svg>
  );
}
