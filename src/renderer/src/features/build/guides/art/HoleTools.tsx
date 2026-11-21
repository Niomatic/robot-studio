import type { MakingGuideId } from '@core/makingGuides';

export type HoleGuideId = Exclude<MakingGuideId, 'nut-in-pocket' | 'heat-set-insert' | 'press-bearing' | 'sheet-bend'>;

const shank = <><rect x="153" y="22" width="14" height="36" rx="2" className="guide-steel" /><path d="M157 27 V51" className="guide-fine" /></>;

const tools = {
  'drill-hole': <>{shank}<path d="M149 44 H171 V89 L160 100 L149 89 Z" className="guide-steel" /><path d="M150 48 C155 55 165 55 170 62 L170 68 C163 62 154 62 150 56 Z M150 66 C156 73 165 74 170 81 L170 87 C164 80 155 80 150 74 Z" className="guide-fixture" /><path d="M150 89 L160 94 L170 89" className="guide-cut" /></>,
  'tap-hole': <>{shank}<path d="M151 45 H169 V56 L173 61 V89 L166 98 H154 L147 89 V61 L151 56 Z" className="guide-steel" /><path className="guide-fine" d="M148 65 L172 61 M148 72 L172 68 M148 79 L172 75 M148 86 L172 82 M151 92 L172 89" /><path className="guide-cut" d="M157 58 V91 M164 58 V91" /></>,
  'ream-hole': <>{shank}<path d="M152 43 H168 L172 53 V88 L168 97 H152 L148 88 V53 Z" className="guide-steel" /><path className="guide-fine" d="M152 55 V88 L155 94 M157 53 V89 L158 95 M163 53 V89 L162 95 M168 55 V88 L165 94" /><path d="M148 85 V88 L152 97 M172 85 V88 L168 97" className="guide-cut" /></>,
  'bore-hole': <><rect x="150" y="23" width="20" height="28" rx="3" className="guide-steel" /><path d="M145 47 H175 V58 H166 V92 L157 97 H148 V59 H145 Z" className="guide-steel" /><path d="M138 89 L150 85 L157 91 L147 98 L136 99 Z" className="guide-brass" /><circle cx="148" cy="92" r="2.3" className="guide-void" /><path d="M138 89 L136 99" className="guide-cut" /></>,
  countersink: <>{shank}<path d="M151 50 H169 V61 H183 V73 L160 98 L137 73 V61 H151 Z" className="guide-steel" /><path d="M139 65 C152 69 155 81 160 96 C163 82 168 69 181 65" className="guide-fine" /><path d="M137 73 L160 98" className="guide-cut" /></>,
  counterbore: <>{shank}<path d="M148 48 H172 V59 H183 V94 L179 97 H168 V111 H152 V97 H141 L137 94 V59 H148 Z" className="guide-steel" /><path className="guide-fine" d="M142 63 C146 78 150 84 153 94 M157 60 C161 74 164 85 169 94 M172 62 C176 74 179 85 180 92 M156 99 V108" /><path className="guide-cut" d="M141 97 H152 M168 97 H179" /></>,
  deburr: <g transform="rotate(36 156 99)"><rect className="guide-fixture" x="149" y="37" width="15" height="40" rx="5" /><path className="guide-steel" d="M153 74 H160 V89 C161 92 165 91 168 94 L168 101 L162 99 C155 98 153 93 153 89 Z" /><path className="guide-fine" d="M154 44 V69 M159 44 V69" /><path className="guide-cut" d="M168 94 V101" /></g>,
} satisfies Record<HoleGuideId, React.JSX.Element>;

export function HoleTool({ id }: { id: HoleGuideId }) {
  return tools[id];
}
