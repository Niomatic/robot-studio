import { z } from 'zod';
import { boardById } from '@core/boards';
import type { Command } from '@core/commands';
import { MAX_SCHEMATIC_IMAGE_BYTES, SCHEMATIC_AVATAR_ICONS, resolvedSchematicAppearance, schematicAppearanceGroup, type SchematicAppearance } from '@core/schematicAppearance';
import type { McpContext, ToolRegistrar } from '../mcp';

const targetSchema = z.object({ kind: z.enum(['board', 'part', 'group']), id: z.string().min(1) }).strict();
const metadata = (appearance: SchematicAppearance | undefined, includeImage: boolean) => appearance ? { ...(appearance.icon ? { icon: appearance.icon } : {}), ...(appearance.color ? { color: appearance.color } : {}), hasImage: !!appearance.imageDataUrl, ...(appearance.imageDataUrl === null ? { imageDataUrl: null } : includeImage && appearance.imageDataUrl ? { imageDataUrl: appearance.imageDataUrl } : {}) } : null;

export function registerSchematicAppearanceTools(tool: ToolRegistrar, { store }: McpContext, run: (command: Command) => Record<string, unknown>): void {
  tool('get_schematic_appearance', {
    description: 'Inspect a board, electrical part or schematic group avatar, including its own override, inherited group override and resolved icon/color. The response omits embedded bitmap data unless includeImageData is explicitly true. Group IDs: boards, actuators, batteries, modules.',
    input: { target: targetSchema, includeImageData: z.boolean().optional() },
  }, ({ target, includeImageData = false }) => {
    const project = store.project, lookup = store.lookup;
    const groupId = schematicAppearanceGroup(project, lookup, target), resolved = resolvedSchematicAppearance(project, lookup, target);
    const group = project.schematicAppearance?.[groupId];
    const own = target.kind === 'board' ? boardById(project, target.id).appearance : target.kind === 'part' ? project.parts.find((part) => part.id === target.id)?.schematicAppearance : group;
    return { target, groupId, override: metadata(own, includeImageData), inheritedGroup: target.kind === 'group' ? null : metadata(group, includeImageData), resolved: { ...metadata(resolved, includeImageData), color: resolved.color ?? null } };
  });
  tool('set_schematic_appearance', {
    description: 'Customize a control-board, electrical part or schematic group avatar. Group IDs are boards, actuators, batteries and modules. Partial appearance objects replace that target override; omitted fields inherit group/default values. Null appearance resets it; imageDataUrl:null explicitly uses an icon instead of an inherited image. Images must be embedded PNG/JPEG/WebP data URLs, at most 256 KiB decoded and 2048 pixels per side; SVG and remote URLs are rejected. This changes display only, never pins, PCB copper or module internals.',
    write: true,
    input: {
      target: targetSchema,
      appearance: z.object({ icon: z.enum(SCHEMATIC_AVATAR_ICONS).optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), imageDataUrl: z.string().max(Math.ceil(MAX_SCHEMATIC_IMAGE_BYTES / 3) * 4 + 32).nullable().optional() }).strict().nullable(),
    },
  }, (args) => run({ type: 'schematic.appearance.set', ...args }));
}
