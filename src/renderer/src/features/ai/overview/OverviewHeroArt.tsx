import { AudioLines, CircuitBoard, Footprints, ScanLine, TextCursorInput } from 'lucide-react';
import './overviewHeroArt.css';

const functions = [
  { name: 'Vision', icon: ScanLine, x: 14, y: 16, route: 'M135 36 C174 36 174 62 213 62' },
  { name: 'Voice', icon: AudioLines, x: 14, y: 104, route: 'M135 124 C174 124 174 98 213 98' },
  { name: 'Motion', icon: Footprints, x: 365, y: 16, route: 'M287 62 C326 62 326 36 365 36' },
  { name: 'Language', icon: TextCursorInput, x: 365, y: 104, route: 'M287 98 C326 98 326 124 365 124' },
];

export function OverviewHeroArt() {
  return (
    <svg className="ai-overview-hero-art" data-ai-overview-hero aria-hidden="true" viewBox="0 0 500 160">
      <path className="ai-hero-boundary" d="M6 28V6h22m444 0h22v22m0 104v22h-22m-444 0H6v-22" />
      <path className="ai-hero-guides" d="M18 80h464M250 11v138M161 13v134m178-134v134" />
      {functions.map(({ name, icon: Icon, x, y, route }) => (
        <g key={name} className={`ai-hero-${name.toLowerCase()}`}>
          <path className="ai-hero-trace-halo" d={route} />
          <path className="ai-hero-trace" d={route} />
          <path className="ai-hero-signal" d={route} pathLength={1} />
          <g transform={`translate(${x} ${y})`}>
            <rect className="ai-hero-function" width="121" height="40" rx="10" />
            <rect className="ai-hero-icon" x="6" y="6" width="28" height="28" rx="7" />
            <Icon x={12} y={12} size={16} strokeWidth={1.7} />
            <text x="42" y="25">{name}</text>
          </g>
          <circle className="ai-hero-port" cx={x < 250 ? 135 : 365} cy={y + 20} r="3" />
        </g>
      ))}
      <rect className="ai-hero-chip-shadow" x="210" y="39" width="80" height="89" rx="16" />
      <rect className="ai-hero-chip-case" x="210" y="34" width="80" height="89" rx="16" />
      <rect className="ai-hero-chip-face" x="222" y="46" width="56" height="65" rx="10" />
      <path className="ai-hero-chip-pins" d="M233 46v-7m11 7v-7m12 7v-7m11 7v-7m-34 72v7m11-7v7m12-7v7m11-7v7m-45-59h-9m9 14h-9m9 14h-9m65-28h9m-9 14h9m-9 14h9" />
      <CircuitBoard x={231} y={60} size={38} strokeWidth={1.45} className="ai-hero-chip-symbol" />
      <circle className="ai-hero-chip-light" cx="271" cy="103" r="2.5" />
    </svg>
  );
}
