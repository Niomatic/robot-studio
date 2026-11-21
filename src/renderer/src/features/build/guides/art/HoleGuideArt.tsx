import { useId, type CSSProperties } from 'react';
import { Axis, Feed, FeedArrow, Leader, RotationArrow } from './GuideDrawing';
import { HoleTool, type HoleGuideId } from './HoleTools';

// Profiles describe the right half of each void from the top surface to the exit.
type Profile = readonly (readonly [halfWidth: number, y: number])[];
const straight = (halfWidth: number): Profile => [[halfWidth, 102], [halfWidth, 144]];
const pilot = straight(10);
const thread: Profile = [[9, 102], [9, 105], ...[106, 113, 120, 127, 134, 141].flatMap((y) => [[14, y], [9, y + 3]] as const)];

const holes = {
  'drill-hole': { before: [], after: straight(11), travel: 55, tool: 'Twist drill', setup: 'Spot mark', finish: 'Through hole', focus: [171, 119] },
  'tap-hole': { before: pilot, after: thread, travel: 56, tool: 'Cutting tap', setup: 'Tap drill hole', finish: 'Internal thread', focus: [174, 127] },
  'ream-hole': { before: pilot, after: straight(12), travel: 57, tool: 'Fluted reamer', setup: 'Predrilled hole', finish: 'Finished wall', focus: [172, 127] },
  'bore-hole': { before: straight(18), after: straight(25), travel: 51, tool: 'Boring bar', setup: 'Existing hole', finish: 'Enlarged bore', focus: [185, 127] },
  countersink: { before: pilot, after: [[23, 102], [10, 116], [10, 144]], travel: 29, tool: 'Cone cutter', setup: 'Through hole', finish: 'Tapered seat', focus: [178, 108] },
  counterbore: { before: pilot, after: [[23, 102], [23, 121], [10, 121], [10, 144]], travel: 24, tool: 'Piloted cutter', setup: 'Pilot hole', finish: 'Flat seat', focus: [180, 121] },
  deburr: { before: pilot, after: [[13, 102], [10, 105], [10, 144]], travel: 4, tool: 'Hook blade', setup: 'Raised burr', finish: 'Clean edge', focus: [171, 104] },
} satisfies Record<HoleGuideId, { before: Profile; after: Profile; travel: number; tool: string; setup: string; finish: string; focus: [number, number] }>;

function Stock({ profile }: { profile: Profile }) {
  return profile.length ? <path className="guide-section" d={[-1, 1].map((side) => {
    const outer = 160 + side * 84;
    return `M${outer} 102 ${profile.map(([x, y]) => `L${160 + side * x} ${y}`).join(' ')} H${outer} Z`;
  }).join(' ')} /> : <path className="guide-section" d="M76 102 H156 L160 105 L164 102 H244 V144 H76 Z" />;
}

function Diameter({ halfWidth }: { halfWidth: number }) {
  const left = 160 - halfWidth;
  const right = 160 + halfWidth;
  return <path className="guide-motion-ink" d={`M${left} 114 H${right} M${left + 4} 111 L${left} 114 L${left + 4} 117 M${right - 4} 111 L${right} 114 L${right - 4} 117`} />;
}

function SeatFastener({ conical }: { conical: boolean }) {
  return <g>
    <path className="guide-steel" d={conical ? 'M138 102 H182 L169 116 V136 H151 V116 Z' : 'M138 104 H182 V121 H169 V136 H151 V121 H138 Z'} />
    <path className="guide-fine" d={conical ? 'M154 103 V109 H166 V103' : 'M152 104 V113 H168 V104'} />
    <path className="guide-fine" d="M152 124 L168 121 M152 129 L168 126 M152 134 L168 131" />
  </g>;
}

const burrs = <path className="guide-hot-ink" d="M146 102 Q150 101 151 96 Q153 98 150 103 M174 102 Q170 101 169 96 Q167 98 170 103" />;

export function HoleGuideArt({ id, phase }: { id: HoleGuideId; phase: number }) {
  const data = holes[id];
  const clip = useId();
  const work = phase === 1;
  const finished = phase === 2;
  return <>
    <Axis />
    <g className="guide-fixture">
      <path d="M59 118 H76 V137 H64 V148 H45 V144 H56 V125 H59 Z M261 118 H244 V137 H256 V148 H275 V144 H264 V125 H261 Z" />
      <path d="M57 146 H111 V154 H57 Z M209 146 H263 V154 H209 Z" />
      <path className="guide-fine" d="M64 120 V130 M256 120 V130 M61 151 H106 M214 151 H259" />
    </g>
    <Stock profile={phase === 0 ? data.before : data.after} />
    {work && <>
      <defs><clipPath id={clip}><rect x="135" y="102" width="50" height="53" className="guide-feed" style={{ '--guide-travel': `${data.travel}px` } as CSSProperties} /></clipPath></defs>
      <g clipPath={`url(#${clip})`}><Stock profile={data.before} /></g>
      {id === 'deburr' && <g className="guide-fade">{burrs}</g>}
      <Feed travel={data.travel}>{id === 'deburr' ? <g className="guide-sweep"><HoleTool id={id} /></g> : <HoleTool id={id} />}</Feed>
      {id !== 'deburr' ? <><FeedArrow /><RotationArrow y={42} /></> : <RotationArrow x={180} y={76} />}
      {id === 'deburr' ? <path className="guide-hot-ink guide-fade" d="M151 99 l-3 -5 M168 97 l3 -5 M174 99 l5 -3" /> : <path className="guide-hot-ink guide-chip" d="M124 100 q-6 -5 -9 -2 m12 10 -6 1 m75 -10 q6 -5 9 -2 m-12 10 6 1" />}
    </>}
    {phase === 0 && <>
      {id === 'deburr' && burrs}
      <g transform="translate(0 -7)"><HoleTool id={id} /></g>
      <Leader from={id === 'deburr' ? [164, 91] : [153, 68]} to={[100, 58]}>{data.tool}</Leader>
      <Leader from={id === 'drill-hole' ? [160, 105] : id === 'bore-hole' ? [178, 103] : [170, id === 'deburr' ? 97 : 103]} to={[215, 92]}>{data.setup}</Leader>
    </>}
    {finished && <>
      {(id === 'countersink' || id === 'counterbore') && <SeatFastener conical={id === 'countersink'} />}
      <Leader from={data.focus} to={[216, 90]}>{data.finish}</Leader>
      {(id === 'bore-hole' || id === 'ream-hole') && <Diameter halfWidth={data.after[0][0]} />}
      {id === 'countersink' && <Leader from={[147, 102]} to={[99, 87]}>Flush head</Leader>}
      {id === 'counterbore' && <Leader from={[146, 105]} to={[100, 86]}>Recessed head</Leader>}
    </>}
  </>;
}
