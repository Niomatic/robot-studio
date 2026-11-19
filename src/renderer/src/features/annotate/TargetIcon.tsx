import { Boxes, Cable, CircuitBoard, CodeXml, FileText, LayoutPanelTop, MapPin, Play, Spline, Square } from 'lucide-react';
import type { AnnotationTargetKind } from '@core/annotations';

const ICONS = { part: Square, assembly: Boxes, net: Cable, copper: Spline, sheet: LayoutPanelTop, board: CircuitBoard, code: CodeXml, file: FileText, motion: Play, place: MapPin } as const;

/** The sign of what a note is about: a part, a sub-assembly, a connection, copper, a page, a board, code, a file, a motion, a place. */
export function TargetIcon({ kind, size = 12 }: { kind: AnnotationTargetKind; size?: number }) {
  const Icon = ICONS[kind] ?? MapPin;
  return <Icon size={size} />;
}
