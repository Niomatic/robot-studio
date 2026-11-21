import { readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { boardById } from '@core/boards';
import type { Command } from '@core/commands';
import { MAX_SCHEMATIC_IMAGE_BYTES, MAX_SCHEMATIC_TITLE, SCHEMATIC_AVATAR_ICONS, resolvedSchematicAppearance, schematicAppearanceGroup, type SchematicAppearance } from '@core/schematicAppearance';
import { schematicImageDataUrl } from '@core/schematicAppearanceImage';
import type { McpContext, ToolRegistrar } from '../mcp';

const targetSchema = z.object({ kind: z.enum(['board', 'part', 'group']), id: z.string().min(1) }).strict();
const metadata = (appearance: SchematicAppearance | undefined, includeImage: boolean) => appearance ? { ...(appearance.icon ? { icon: appearance.icon } : {}), ...(appearance.color ? { color: appearance.color } : {}), hasImage: !!appearance.imageDataUrl, ...(appearance.imageDataUrl === null ? { imageDataUrl: null } : includeImage && appearance.imageDataUrl ? { imageDataUrl: appearance.imageDataUrl } : {}) } : null;

/** A picture file on this computer as the data URL the project keeps; only a real PNG, JPEG or WebP of the allowed size is read. */
export function pictureFile(path: string, maxBytes = MAX_SCHEMATIC_IMAGE_BYTES, dataUrl = schematicImageDataUrl): string {
  if (!isAbsolute(path)) throw new Error('imageFile must be an absolute path to a PNG, JPEG or WebP file on this computer.');
  const file = statSync(path);
  if (!file.isFile() || file.size > maxBytes) throw new Error(`Choose a PNG, JPEG or WebP file of at most ${maxBytes / 1024} KiB.`);
  return dataUrl(readFileSync(path));
}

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
    description: 'Customize a control-board, electrical part or schematic group avatar. Group IDs are boards, actuators, batteries and modules. Partial appearance objects replace that target override; omitted fields inherit group/default values. Null appearance resets it; imageDataUrl:null explicitly uses an icon instead of an inherited image. A picture is given as imageFile (an absolute path to a PNG/JPEG/WebP file on this computer, read once) or as an embedded imageDataUrl; at most 256 KiB decoded and 2048 pixels per side; SVG and remote URLs are rejected. A part\'s picture is its square avatar: at the top left of its symbol on the schematic sheet (shown large when pointed at), in the navigator and in System Overview, so give every purchased board or module one (a render or a photo the project may use) — a reader then knows the Raspberry Pi from the ESP32 at a glance. Make pictures square (1 : 1, about 256 × 256 px, the unit centred on a transparent background); another shape is fitted inside the square. title (parts only, up to 48 characters) is the friendly name written beside the avatar — what the unit is to a reader, such as "ESP32 controller" or "Servo driver, left legs"; the exact module is written under it; absent, the part\'s own name is used. The picture is saved in the project package as a file of its own. icon is the kind of hardware the part is — board, module, sensor, camera, component, power (a regulator, a BEC, a supply), radio (an antenna, a Wi-Fi or Bluetooth module), display, motor, dc-motor, bldc, stepper, servo, battery: it is also the part\'s icon in the robot\'s outline and its right-click menu, so a person tells a servo from a camera or a battery at a glance. Every electrical part has one worked out from its module (its category, its specs, its tags — a sensor tagged camera is a camera); set it only where that guess is wrong or a part deserves a more telling kind, and send the rest of the part\'s appearance with it, as it is replaced whole. This changes display only, never pins, PCB copper or module internals.',
    write: true,
    input: {
      target: targetSchema,
      appearance: z.object({ icon: z.enum(SCHEMATIC_AVATAR_ICONS).optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), imageDataUrl: z.string().max(Math.ceil(MAX_SCHEMATIC_IMAGE_BYTES / 3) * 4 + 32).nullable().optional(), imageFile: z.string().max(1024).optional(), title: z.string().max(MAX_SCHEMATIC_TITLE).optional() }).strict().nullable(),
    },
  }, ({ target, appearance }) => {
    if (appearance?.imageFile !== undefined && appearance.imageDataUrl !== undefined) throw new Error('Give a picture as imageFile or as imageDataUrl, not both.');
    const { imageFile, ...rest } = appearance ?? {};
    return run({ type: 'schematic.appearance.set', target, appearance: appearance === null ? null : imageFile !== undefined ? { ...rest, imageDataUrl: pictureFile(imageFile) } : rest });
  });
}
