import { z } from 'zod';
import { CLEARANCE_FITS, HOLE_STANDARDS, STANDARD_HOLE_KINDS, holePresetSizes, resolveHolePreset } from '@core/holeStandards';
import { parseThread } from '@core/drawing/thread';
import type { ToolRegistrar } from '../mcp';

const kinds = [...STANDARD_HOLE_KINDS, 'externalThread'] as const;
const shaftStandard = { standard: 'ISO 261', source: 'https://www.iso.org/standard/4165.html', table: 'ISO 261:1998 metric diameter and pitch combinations', representations: ['cosmetic', 'modeled'] };

export function registerHolePresetTool(tool: ToolRegistrar): void {
  tool('list_hole_presets', {
    description: 'Find the common metric Hole Wizard and external thread sizes in the Part editor. With a kind and size, returns feature parameters for create_solid_part. Complete a hole with its entry point (at), axis and optional blind depth. Complete an external thread with the shaft end point (at), inward axis and length. All dimensions are mm.',
    input: {
      kind: z.enum(kinds).optional(),
      size: z.string().optional().describe('Catalog designation such as M3 or M8x1. Omit to see available sizes.'),
      fit: z.enum(CLEARANCE_FITS).optional().describe('ISO 273 clearance series; default medium.'),
    },
  }, ({ kind, size, fit }) => {
    if (fit && (kind !== 'clearance' || !size)) throw new Error('Choose the clearance kind and a size to select a fit.');
    if (size && !kind) throw new Error('Choose a kind to look up a size.');
    if (!kind || !size) {
      const families = (kind ? [kind] : kinds).map(family => ({
        kind: family, ...(family === 'externalThread' ? shaftStandard : HOLE_STANDARDS[family]),
        sizes: holePresetSizes(family === 'externalThread' ? 'tapped' : family),
        ...(family === 'clearance' ? { fits: CLEARANCE_FITS } : {}),
      }));
      return { families };
    }
    if (kind === 'externalThread') {
      if (!holePresetSizes('tapped').includes(size)) throw new Error(`Unknown external thread preset size: ${size}.`);
      const thread = parseThread(size);
      return { ...shaftStandard, nominal: thread.nominal, pitch: thread.pitch, parameters: { op: 'externalThread', thread: thread.name, representation: 'cosmetic' } };
    }
    const preset = kind === 'clearance' ? { kind, size, fit: fit ?? 'medium' } : { kind, size };
    const { diameter, profile, ...details } = resolveHolePreset(preset);
    return { ...HOLE_STANDARDS[kind], ...details, parameters: { op: 'hole', diameter, ...(profile ? { profile } : {}), preset } };
  });
}
