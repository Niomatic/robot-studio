import { extensionPath } from '../extensions';
import { modelPath } from '../ai/models';
import type { AiModel } from '../ai/types';
import { taskFolder, type LearningTask } from '../ai/tasks';
import { joints } from '../joints';
import { BITMAP_IMAGE_EXTENSION } from '../bitmapImage';
import { projectCoverBytes } from '../projectCover';
import { SCHEMATIC_IMAGE_EXTENSION, schematicImageBytes } from '../schematicAppearanceImage';
import { motionDuration } from '../motion';
import { stepAssets } from '../solid';
import { CATEGORY_LABEL, PROCESS_LABEL, type Extension, type ModuleDef, type Project } from '../types';
import { PACKAGE_FORMAT, fileName, toJson, type Manifest, type Package, type PackageEntry } from './format';
import { packModuleGuides } from './guides';

export interface PackInput {
  project: Project;
  /** The standard parts the package keeps a copy of: every one the robot uses. */
  library: ModuleDef[];
  /** Who writes it: "Robot Studio 0.1.0". */
  generator: string;
}

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/**
 * The project as the files of its package. This function is the layout of the standard:
 * which key of the project goes to which file, in the order the manifest lists them.
 * Reading (unpack.ts) goes by what each file `holds`, never by this table, so the layout
 * can grow without leaving older packages behind.
 */
export function packProject({ project, library, generator }: PackInput): Package {
  const { format, id, name, description, coverImageDataUrl, createdAt, updatedAt, parts, motions, firmware, customModules, ...rest } = project as Project & Record<string, unknown>;
  const files: PackageEntry[] = [];
  const texts: Record<string, string> = {};
  // Two things never share a file — not even on a disk that takes "Main.ino" and "main.ino" for one: the second is numbered.
  const taken = new Set<string>();
  const add = (entry: PackageEntry, text?: string): string => {
    let path = entry.path;
    for (let n = 2; taken.has(path.toLowerCase()); n++) path = entry.path.replace(/(\.[^./]*)?$/, `-${n}$1`);
    taken.add(path.toLowerCase());
    files.push({ ...entry, path });
    if (text !== undefined) texts[path] = text;
    return path;
  };

  // A picture is a file of its own, not text inside JSON: the appearance names it by `image`, and a reader puts it back.
  const binaries: Record<string, Uint8Array> = {};
  const pictures: { entry: PackageEntry; bytes: Uint8Array; owner: Record<string, unknown> }[] = [];
  const picture = (appearance: unknown, id: string, title: string, at = `electrical/schematic/pictures/${fileName(id.replace(':', '-'))}`): unknown => {
    if (!appearance || typeof appearance !== 'object' || typeof (appearance as { imageDataUrl?: unknown }).imageDataUrl !== 'string') return appearance;
    const { imageDataUrl, ...kept } = appearance as { imageDataUrl: string };
    const { type, bytes } = schematicImageBytes(imageDataUrl);
    const path = `${at}.${SCHEMATIC_IMAGE_EXTENSION[type]}`;
    // Named by where it is meant to go; `place` corrects it should that name be taken.
    const owner: Record<string, unknown> = { ...kept, image: path };
    pictures.push({ entry: { path, holds: 'image', kind: 'picture', title, summary: `${type.toUpperCase()} · ${Math.max(1, Math.round(bytes.length / 1024))} KiB`, id }, bytes, owner });
    return owner;
  };
  /** Lists the pictures gathered so far. */
  const place = () => {
    for (const { entry, bytes, owner } of pictures.splice(0)) {
      const path = add(entry);
      owner.image = path;
      binaries[path] = bytes;
    }
  };

  /** A file of project keys; written when it has any. */
  const keys = (path: string, kind: string, title: string, names: string[], summary?: string, extra: Record<string, unknown> = {}) => {
    const doc: Record<string, unknown> = {};
    for (const key of names) {
      if (rest[key] !== undefined) doc[key] = rest[key];
      delete rest[key];
    }
    Object.assign(doc, extra);
    if (Object.keys(doc).length) add({ path, holds: 'project', kind, title, ...(summary ? { summary } : {}) }, toJson(doc));
  };

  /** Fields taken off the parts, by part id: one concern of a part, kept in the folder of that concern. Listed by the returned call. */
  const bare = parts.map((part) => ({ ...part, ...(part.schematicAppearance ? { schematicAppearance: picture(part.schematicAppearance, `part:${part.id}`, `Picture of ${part.id}`) } : {}) }) as Record<string, unknown>);
  const loose = rest as Record<string, unknown>;
  if (Array.isArray(loose.boards)) loose.boards = (loose.boards as Record<string, unknown>[]).map((board) => (board.appearance ? { ...board, appearance: picture(board.appearance, `board:${board.id}`, `Picture of board ${board.id}`) } : board));
  if (loose.schematicAppearance && typeof loose.schematicAppearance === 'object') loose.schematicAppearance = Object.fromEntries(Object.entries(loose.schematicAppearance).map(([group, look]) => [group, picture(look, `group:${group}`, `Picture of the ${group} group`)]));
  const fields = (path: string, kind: string, title: string, names: string[], what: string): (() => void) => {
    const byPart: Record<string, Record<string, unknown>> = {};
    for (const part of bare) {
      for (const field of names) {
        if (part[field] === undefined) continue;
        (byPart[part.id as string] ??= {})[field] = part[field];
        delete part[field];
      }
    }
    const n = Object.keys(byPart).length;
    return () => {
      if (n) add({ path, holds: 'parts', kind, title, summary: count(n, what) }, toJson({ parts: byPart }));
    };
  };

  // What is kept apart from a part is taken off first: the assembly lists what is left of it.
  const wires = fields('mechanical/wires.json', 'wires', 'Wires', ['route', 'length'], 'wire');
  // boardId, schematicSheetId, schematicAppearance and schematicEditedAt are the multi-board schematic's fields of a part.
  const sheet = fields('electrical/schematic/sheet.json', 'schematic', 'Schematic sheet', ['schematic', 'boardId', 'schematicSheetId', 'schematicAppearance', 'schematicEditedAt'], 'symbol');
  const targets = fields('code/targets.json', 'targets', 'Build targets', ['build'], 'controller');

  // What this project sets for itself over the person's settings (brief 180).
  keys('settings.json', 'data', 'Settings of this project', ['preferences'], `${count(Object.keys(project.preferences ?? {}).length, 'setting')} set for this project, over the person's own`);

  // ── mechanical ──
  keys('mechanical/assembly.json', 'assembly', 'Assembly', ['assemblies'], `${count(parts.length, 'part')} in ${count(project.assemblies.length, 'sub-assembly', 'sub-assemblies')}`, { parts: bare });
  keys('mechanical/assembly-steps.json', 'data', 'Assembly steps', ['assemblySteps'], `${count(project.assemblySteps?.length ?? 0, 'step')} of putting the robot together, in order`);
  keys('mechanical/mates.json', 'mates', 'Mates and joints', ['mates'], `${count(project.mates.length, 'mate')}, ${count(joints(project).length, 'joint')}`);
  keys('mechanical/drive-base.json', 'data', 'Drive base', ['driveBase'], project.driveBase?.kind);
  keys('mechanical/sensors.json', 'data', 'Simulation sensors', ['sensors'], count(project.sensors?.length ?? 0, 'sensor'));
  wires();
  for (const motion of motions) {
    const summary = `${motionDuration(motion)} s · ${count(motion.keyframes.length, 'keyframe')}${motion.loop ? ' · repeats' : ''}`;
    add({ path: `mechanical/motions/${fileName(motion.id)}.json`, holds: 'motion', kind: 'motion', title: motion.name, summary, id: motion.id }, toJson(motion));
  }

  // ── electrical ──
  keys('electrical/schematic/nets.json', 'nets', 'Netlist', ['nets'], count(project.nets.length, 'net'));
  place();
  sheet();
  // How nets are drawn where somebody drew them: the drawing, by net id, apart from the netlist.
  keys('electrical/schematic/wires.json', 'data', 'Drawn wires', ['schematicWires', 'schematicLabels'], count(Object.keys(project.schematicWires ?? {}).length, 'net') + ' drawn by hand' + (project.schematicLabels?.length ? `, ${count(project.schematicLabels.length, 'net')} as labels` : ''));
  // Keys of the multi-board schematic: the boards of the robot and how its drawings look.
  keys('electrical/schematic/appearance.json', 'data', 'Schematic appearance', ['schematicAppearance']);
  keys('electrical/schematic/title.json', 'data', 'Title block', ['titleBlock'], 'What every page\'s title block says');
  keys('electrical/schematic/symbols.json', 'data', 'Symbol edits', ['symbolEdits'], 'On which side of its box each pin of a module stands, in order');
  keys('electrical/schematic/erc.json', 'data', 'Rule check settings', ['ercSettings'], 'Which rules of KiCad\'s electrical check are errors, warnings or ignored, and which pin kinds may share a net');
  keys('electrical/schematic/overview.json', 'data', 'System overview layout', ['schematicOverview']);
  keys('electrical/boards.json', 'data', 'Boards', ['boards']);
  const pcb = project.pcb;
  keys('electrical/pcb/board.json', 'pcb', 'Board', ['pcb'], `${pcb.width} × ${pcb.height} mm · ${count(Object.keys(pcb.placements).length, 'footprint')} · ${count(pcb.traces.length, 'track')}`);

  // ── code ──
  targets();
  for (const source of firmware) {
    const path = `code/${fileName(source.partId)}/${source.path}`;
    add({ path, holds: 'code', kind: 'code', title: source.path, summary: count(source.content.split('\n').length, 'line'), controller: source.partId, file: source.path }, source.content);
  }

  // ── controls ──
  keys('controls/controls.json', 'controls', 'Controls', ['controls'], count(project.controls.length, 'control'));
  keys('controls/connections.json', 'connections', 'Connections', ['connections'], count(project.connections?.length ?? 0, 'connection'));

  // ── what was asked of the agent: the person's notes, and where the agent stands with each (brief 204) ──
  const notes = project.annotations ?? [];
  keys('agent/annotations.json', 'annotations', 'Notes for the agent', ['annotations'], `${count(notes.filter((note) => note.status === 'queued').length, 'note')} waiting for the agent · ${count(notes.filter((note) => note.status !== 'queued').length, 'note')} taken`);

  // ── extensions: what each is and does, its picture beside its folder, and its files as they are on disk ──
  const extensions = (Array.isArray(loose.extensions) ? loose.extensions : []) as Extension[];
  // An extension's picture is "extensions/<id>.png": beside its folder, so it never meets a file of its own.
  if (extensions.length) loose.extensions = extensions.map((e) => picture(e, `extension:${e.id}`, `Picture of ${e.title}`, extensionPath(e.id)));
  keys('extensions/extensions.json', 'extensions', 'Apps & tools', ['extensions'], count(extensions.length, 'extension'));
  place();
  for (const e of extensions) for (const file of e.files) add({ path: extensionPath(e.id, file), holds: 'file', kind: 'extension-file', title: file.slice(file.lastIndexOf('/') + 1), id: e.id });

  // ── AI models (brief 220): what each is and where it runs, and its files as they are on disk ──
  const aiModels = (Array.isArray(loose.aiModels) ? loose.aiModels : []) as AiModel[];
  keys('ai/models.json', 'ai', 'AI models', ['aiModels'], count(aiModels.length, 'model'));
  keys('ai/destinations.json', 'ai', 'AI destinations', ['aiDestinations'], count(Array.isArray(loose.aiDestinations) ? loose.aiDestinations.length : 0, 'destination'));
  // Training runs: the record of each. Its log and what its trainer wrote stay in ai/runs/<id>/ on the computer that ran it.
  keys('ai/runs.json', 'ai', 'Training runs', ['aiRuns'], count(Array.isArray(loose.aiRuns) ? loose.aiRuns.length : 0, 'run'));
  for (const m of aiModels) for (const file of m.files) add({ path: modelPath(m.id, file.path), holds: 'file', kind: 'model-file', title: file.path.slice(file.path.lastIndexOf('/') + 1), id: m.id });
  // Learning tasks (package AI5): the record of each, and its code as files on disk. The robot written for its trainer (robot/) is derived: never listed.
  const aiTasks = (Array.isArray(loose.aiTasks) ? loose.aiTasks : []) as LearningTask[];
  keys('ai/tasks.json', 'ai', 'Learning tasks', ['aiTasks'], count(aiTasks.length, 'task'));
  for (const t of aiTasks) for (const file of t.files) add({ path: `${taskFolder(t.id)}/${file.path}`, holds: 'file', kind: 'task-file', title: file.path.slice(file.path.lastIndexOf('/') + 1), id: t.id });

  // ── modules: the designs of this project, then its copy of the standard parts it uses ──
  const assets = new Map<string, string>();
  const guideFolders = new Set<string>();
  const module = (def: ModuleDef, scope: 'project' | 'library') => {
    const { source: _source, ...json } = def;
    const made = def.manufacturing;
    const path = made ? `custom/${fileName(def.id)}.json` : `library/${def.category}/${fileName(def.id)}.json`;
    const summary = made ? [PROCESS_LABEL[made.process], made.material].filter(Boolean).join(' · ') : CATEGORY_LABEL[def.category];
    add({ path, holds: 'module', kind: made ? 'custom' : 'library', title: def.name, summary, id: def.id, scope }, toJson(packModuleGuides(json, guideFolders, add, binaries)));
    for (const asset of stepAssets(def.solid?.features ?? [])) if (!assets.has(asset)) assets.set(asset, typeof def.specs.source_file === 'string' ? def.specs.source_file : asset);
  };
  for (const def of customModules) module(def, 'project');
  const own = new Set(customModules.map((m) => m.id));
  for (const def of library) if (!own.has(def.id)) module(def, 'library');

  // ── assets ──
  if (coverImageDataUrl) {
    const { bytes, type } = projectCoverBytes(coverImageDataUrl);
    const path = add({ path: `assets/cover.${BITMAP_IMAGE_EXTENSION[type]}`, holds: 'image', kind: 'project-cover', title: 'Project cover' });
    binaries[path] = bytes;
  }
  for (const [asset, title] of assets) add({ path: `assets/models/${asset}`, holds: 'asset', kind: 'model', title });

  const manifest: Manifest = {
    format: PACKAGE_FORMAT,
    schema: format,
    generator,
    project: { id, name, description, createdAt, updatedAt },
    files,
    ...(Object.keys(rest).length ? { settings: rest } : {}),
  };
  return { manifest, texts, binaries };
}
