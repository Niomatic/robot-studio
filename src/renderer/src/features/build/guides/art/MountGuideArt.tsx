import { Axis, Base, Feed, FeedArrow, Leader } from './GuideDrawing';

type MountGuideId = 'nut-in-pocket' | 'heat-set-insert' | 'press-bearing';

const mounts = {
  'nut-in-pocket': { travel: 21, part: 'Hex nut', host: 'Printed pocket', installed: 'Nut on shoulder', seatPoint: [183, 130] },
  'heat-set-insert': { travel: 28, part: 'Brass insert', host: 'Printed boss', installed: 'Flush insert', seatPoint: [174, 108] },
  'press-bearing': { travel: 25, part: 'Ball bearing', host: 'Bore shoulder', installed: 'Outer ring seated', seatPoint: [191, 133] },
} satisfies Record<MountGuideId, { travel: number; part: string; host: string; installed: string; seatPoint: [number, number] }>;

function Threads({ ends = 122 }: { ends?: number }) {
  return <path className="guide-fine" d={Array.from({ length: Math.floor((ends - 110) / 4) }, (_, i) => {
    const y = 112 + i * 4;
    return `M146 ${y}l5 2 m18 0 5-2`;
  }).join(' ')} />;
}

function HexPlan({ installed }: { installed: boolean }) {
  return <g transform="translate(251 48)">
    <circle r="24" className="guide-fixture" />
    <path className={installed ? 'guide-steel' : 'guide-void'} d="M-11 -17 H11 L21 0 L11 17 H-11 L-21 0 Z" />
    <circle r="7.5" className="guide-void" />
    <path className="guide-axis" d="M-10 0 H10 M0 -10 V10" />
    <text y="34" textAnchor="middle" className="guide-caption">Pocket plan</text>
  </g>;
}

function Host({ id }: { id: MountGuideId }) {
  if (id === 'press-bearing') return <>
    <path className="guide-section" d="M70 108 H119 L124 113 V133 H133 V145 H70 Z M250 108 H201 L196 113 V133 H187 V145 H250 Z" />
    <path className="guide-fine" d="M77 113 H116 M204 113 H243" />
    <path className="guide-cut" d="M124 133 H133 M187 133 H196" />
  </>;
  if (id === 'heat-set-insert') return <>
    <path className="guide-printed" d="M68 133 H123 V114 L129 108 H141 L143 111 V135 H151 V145 H68 Z M252 133 H197 V114 L191 108 H179 L177 111 V135 H169 V145 H252 Z" />
    <path className="guide-fine" d="M127 117 V131 M193 117 V131" />
  </>;
  return <>
    <path className="guide-printed" d="M68 108 H134 V130 H151 V145 H68 Z M252 108 H186 V130 H169 V145 H252 Z" />
    <path className="guide-cut" d="M135 130 H151 M169 130 H185" />
  </>;
}

function Hardware({ id }: { id: MountGuideId }) {
  if (id === 'press-bearing') return <>
    <path className="guide-steel" d="M125 108 H133 L136 112 V129 L133 133 H125 Z M195 108 H187 L184 112 V129 L187 133 H195 Z M143 108 H151 V133 H143 L140 129 V112 Z M177 108 H169 V133 H177 L180 129 V112 Z" />
    <circle className="guide-steel" cx="138" cy="120.5" r="5.2" /><circle className="guide-steel" cx="182" cy="120.5" r="5.2" />
    <path className="guide-fine" d="M129 112 V129 M147 112 V129 M173 112 V129 M191 112 V129 M135 120.5 H141 M179 120.5 H185" />
  </>;
  if (id === 'heat-set-insert') return <>
    <path className="guide-brass" d="M142 108 H151 V134 H146 L144 129 L141 127 L143 124 L141 121 L143 118 L141 115 L143 112 Z M178 108 H169 V134 H174 L176 129 L179 127 L177 124 L179 121 L177 118 L179 115 L177 112 Z" />
    <path className="guide-fine" d="M143 110 L149 115 M143 115 L148 120 M143 122 L149 126 M177 110 L171 115 M177 115 L172 120 M177 122 L171 126" />
    <Threads ends={133} />
  </>;
  return <>
    <path className="guide-steel" d="M138 109 H151 V130 H138 L135 127 V112 Z M182 109 H169 V130 H182 L185 127 V112 Z" />
    <path className="guide-fine" d="M141 111 V127 M179 111 V127" />
    <Threads ends={128} />
  </>;
}

function Driver({ id }: { id: MountGuideId }) {
  if (id === 'press-bearing') return <>
    <path className="guide-steel" d="M148 44 H172 V72 H196 V108 H186 V83 H134 V108 H124 V72 H148 Z" />
    <path className="guide-fine" d="M153 48 V72 M132 77 H188 M129 84 V104 M191 84 V104" />
    <path className="guide-cut" d="M124 108 H133 M187 108 H196" />
  </>;
  if (id === 'heat-set-insert') return <>
    <rect className="guide-fixture" x="149" y="43" width="22" height="33" rx="5" />
    <path className="guide-steel" d="M154 74 H166 V97 L171 102 V108 H165 V114 H155 V108 H149 V102 L154 97 Z" />
    <path className="guide-fine" d="M154 51 V67 M159 77 V98 M155 104 H165" />
    <path className="guide-hot-ink" d="M140 104 q-5 4 -1 8 m42 -8 q5 4 1 8" />
  </>;
  return <>
    <path className="guide-steel" d="M151 50 H169 V92 H184 V110 H173 V102 H147 V110 H136 V92 H151 Z" />
    <path className="guide-fine" d="M156 55 V91 M139 96 H181" />
  </>;
}

export function MountGuideArt({ id, phase }: { id: MountGuideId; phase: number }) {
  const data = mounts[id];
  const work = phase === 1;
  return <>
    <Axis />
    <Base />
    <Host id={id} />
    {id === 'nut-in-pocket' && <HexPlan installed={phase === 2} />}
    {phase === 0 && <>
      {id === 'heat-set-insert' && <g transform="translate(0 -30)"><Driver id={id} /></g>}
      <g transform={`translate(0 ${id === 'heat-set-insert' ? -3 : -data.travel - 8})`}><Hardware id={id} /></g>
      <Leader from={[147, id === 'heat-set-insert' ? 111 : 87]} to={[102, id === 'heat-set-insert' ? 85 : 59]}>{data.part}</Leader>
      <Leader from={[id === 'press-bearing' ? 195 : 183, id === 'press-bearing' ? 133 : 116]} to={[209, 96]}>{data.host}</Leader>
    </>}
    {work && <>
      <Feed travel={data.travel}><g transform={`translate(0 ${-data.travel})`}><Driver id={id} /><Hardware id={id} /></g></Feed>
      {id === 'press-bearing' ? <><FeedArrow x={105} y={49} /><FeedArrow x={215} y={49} /><Leader from={[127, 83]} to={[87, 100]}>Outer ring only</Leader></> : <FeedArrow x={202} y={55} />}
    </>}
    {phase === 2 && <>
      <Hardware id={id} />
      <Leader from={data.seatPoint} to={[211, id === 'nut-in-pocket' ? 104 : 90]}>{data.installed}</Leader>
      <Leader from={[160, 139]} to={[103, 128]}>{id === 'press-bearing' ? 'Clear bore' : 'Open thread'}</Leader>
    </>}
  </>;
}
