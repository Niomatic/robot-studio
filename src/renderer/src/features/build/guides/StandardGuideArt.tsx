import { useId, type CSSProperties } from 'react';
import { SVG_GUIDE_HEIGHT, SVG_GUIDE_WIDTH, type MakingGuideId } from '@core/makingGuides';
import { HoleGuideArt } from './art/HoleGuideArt';
import { MountGuideArt } from './art/MountGuideArt';
import { SheetBendArt } from './art/SheetBendArt';
import './standardGuideArt.css';

export function StandardGuideArt({ id, phase, playing, still = false }: { id: MakingGuideId; phase: number; playing: boolean; still?: boolean }) {
  const uid = useId();
  const paints = Object.fromEntries(['field', 'grid', 'steel', 'brass', 'section', 'printed'].map((part) => [`--guide-${part}`, `url(#${uid}-${part})`])) as CSSProperties;
  return <svg className={`making-guide-art${playing ? ' is-playing' : ''}${still ? ' is-still' : ''}`} viewBox={`0 0 ${SVG_GUIDE_WIDTH} ${SVG_GUIDE_HEIGHT}`} aria-hidden="true" style={paints}>
    <defs>
      <radialGradient id={`${uid}-field`} cx="50%" cy="43%" r="68%"><stop className="guide-field-light" /><stop offset="100%" className="guide-field-dark" /></radialGradient>
      <pattern id={`${uid}-grid`} width="10" height="10" patternUnits="userSpaceOnUse"><path className="guide-grid-line" d="M 10 0 H 0 V 10" /></pattern>
      <linearGradient id={`${uid}-steel`} x2="100%" y2="12%"><stop className="guide-steel-dark" /><stop offset="36%" className="guide-steel-light" /><stop offset="64%" className="guide-steel-mid" /><stop offset="100%" className="guide-steel-dark" /></linearGradient>
      <linearGradient id={`${uid}-brass`} x2="100%" y2="24%"><stop className="guide-brass-dark" /><stop offset="40%" className="guide-brass-light" /><stop offset="75%" className="guide-brass-mid" /><stop offset="100%" className="guide-brass-dark" /></linearGradient>
      <pattern id={`${uid}-section`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(34)"><rect className="guide-section-base" width="5" height="5" /><path className="guide-section-line" d="M0 0 V5" /></pattern>
      <pattern id={`${uid}-printed`} width="6" height="4" patternUnits="userSpaceOnUse"><rect className="guide-printed-base" width="6" height="4" /><path className="guide-printed-line" d="M0 0 H6" /></pattern>
    </defs>
    <rect width={SVG_GUIDE_WIDTH} height={SVG_GUIDE_HEIGHT} className="guide-field" />
    <rect x="17" y="10" width="286" height="160" className="guide-grid" />
    <path className="guide-frame-marks" d="M17 19 V10 H26 M294 10 H303 V19 M303 161 V170 H294 M26 170 H17 V161" />
    {id === 'sheet-bend' ? <SheetBendArt phase={phase} />
      : id === 'nut-in-pocket' || id === 'heat-set-insert' || id === 'press-bearing' ? <MountGuideArt id={id} phase={phase} />
      : <HoleGuideArt id={id} phase={phase} />}
  </svg>;
}
