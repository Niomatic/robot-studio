import type { SheetFinding } from '@core/schematicConnect';
import type { Issue } from '@core/types';
import type { NetView, Sym } from '@/features/wiring/wiringModel';

/** The checks that are about the electrical side: what the schematic marks. */
const ELECTRICAL = /^(net|part|module|sch)\./;

export interface SheetMark {
  key: string;
  x: number;
  y: number;
  severity: 'error' | 'warning';
  messages: string[];
}

/**
 * What is wrong on a sheet, where: a finding of the drawing at its pin; a check of a net once, at its first pin on this
 * sheet; a check of a part at the top right of its symbol.
 */
export function sheetMarks(symbols: Sym[], nets: NetView[], findings: SheetFinding[], issues: Issue[]): SheetMark[] {
  const marks: SheetMark[] = findings.map((finding) => ({ key: `${finding.code}:${finding.pin.partId}.${finding.pin.pinId}`, x: finding.x, y: finding.y, severity: 'warning', messages: [finding.message] }));
  const electrical = issues.filter((issue) => issue.severity !== 'info' && ELECTRICAL.test(issue.code));
  const add = (key: string, x: number, y: number, own: Issue[]) => {
    const at = marks.find((mark) => mark.key === key);
    if (at) { at.messages.push(...own.map((issue) => issue.message)); if (own.some((issue) => issue.severity === 'error')) at.severity = 'error'; return; }
    marks.push({ key, x, y, severity: own.some((issue) => issue.severity === 'error') ? 'error' : 'warning', messages: own.map((issue) => issue.message) });
  };
  for (const issue of electrical.filter((item) => item.net)) {
    const end = nets.find((view) => view.net.name === issue.net)?.ends[0];
    if (end) add(`net:${issue.net}`, end.x, end.y, [issue]);
  }
  for (const sym of symbols) {
    const own = electrical.filter((issue) => !issue.net && issue.parts?.includes(sym.part.id));
    if (own.length) add(`part:${sym.part.id}`, sym.x + sym.layout.body.x1, sym.y + sym.layout.body.y0, own);
  }
  return marks;
}

/** The marks, drawn: a small ringed "!" that names what is wrong when pointed at. */
export function SheetMarks({ marks, current }: { marks: SheetMark[]; current: string | null }) {
  return <g className="schematic-marks">{marks.map((mark) => (
    <g key={mark.key} className={`schematic-mark ${mark.severity} ${current === mark.key ? 'current' : ''}`} transform={`translate(${mark.x},${mark.y})`}>
      <title>{mark.messages.join('\n')}</title>
      <circle r={11} />
      <text y={4.5} textAnchor="middle">!</text>
    </g>
  ))}</g>;
}
