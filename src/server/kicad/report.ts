import { z } from 'zod';
import type { PinRef, Project, Vec2 } from '@core/types';

const item = z.object({ uuid: z.string(), description: z.string(), pos: z.object({ x: z.number().finite(), y: z.number().finite() }) });
const violation = z.object({ type: z.string(), description: z.string(), severity: z.enum(['error', 'warning', 'exclusion']), items: z.array(item), excluded: z.boolean().optional() });
const header = z.object({ coordinate_units: z.enum(['mm', 'mils', 'in']), kicad_version: z.string() });
const drc = header.extend({ violations: z.array(violation), unconnected_items: z.array(violation), schematic_parity: z.array(violation) });
const erc = header.extend({ sheets: z.array(z.object({ path: z.string(), violations: z.array(violation) })) });

export interface KicadFinding {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  parts: string[];
  nets: string[];
  excluded: boolean;
  sheet?: string;
  items: { uuid: string; description: string; at: Vec2 }[];
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const named = (text: string, name: string) => new RegExp(`(?<![A-Za-z0-9_])${escape(name)}(?![A-Za-z0-9_])`).test(text);

/** Parse both official report schemas; an unrecognized report must never look rule-clean. */
export function parseReport(text: string, kind: 'erc' | 'drc', project: Project, uuidParts: Record<string, string> = {}, uuidPins: Record<string, PinRef> = {}): { ok: boolean; version: string; findings: KicadFinding[] } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('KiCad did not produce a valid JSON rule-check report.'); }
  const parsed = kind === 'drc' ? drc.safeParse(raw) : erc.safeParse(raw);
  if (!parsed.success) throw new Error(`KiCad returned an unsupported ${kind.toUpperCase()} report: ${parsed.error.issues[0]?.message}.`);
  const report = parsed.data;
  const scale = report.coordinate_units === 'in' ? 25.4 : report.coordinate_units === 'mils' ? 0.0254 : 1;
  const entries = 'sheets' in report
    ? report.sheets.flatMap((sheet) => sheet.violations.map((v) => ({ v, sheet: sheet.path })))
    : [...report.violations, ...report.unconnected_items, ...report.schematic_parity].map((v) => ({ v, sheet: undefined }));
  const findings: KicadFinding[] = entries.map(({ v, sheet }) => {
    const text = [v.description, ...v.items.map((i) => i.description)].join('\n');
    const mapped = v.items.map((i) => uuidParts[i.uuid]).filter(Boolean);
    const mappedPins = v.items.map((i) => uuidPins[i.uuid]).filter(Boolean);
    return {
      code: `kicad.${kind}.${v.type}`, severity: v.severity === 'exclusion' ? 'info' : v.severity,
      message: v.description, excluded: v.excluded === true || v.severity === 'exclusion',
      parts: [...new Set([...mapped, ...project.parts.filter((p) => named(text, p.id)).map((p) => p.id)])],
      nets: project.nets.filter((net) => named(text, net.name) || net.nodes.some((node) => mappedPins.some((pin) => pin.partId === node.partId && pin.pinId === node.pinId))).map((net) => net.id),
      ...(sheet ? { sheet } : {}),
      items: v.items.map((i) => ({ uuid: i.uuid, description: i.description, at: [i.pos.x * scale, i.pos.y * scale] })),
    };
  });
  return { ok: !findings.some((finding) => !finding.excluded), version: report.kicad_version, findings };
}
