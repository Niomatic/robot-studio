import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Command } from '@core/commands';
import { blockSlug, blockSummary, designBlockOf, readDesignBlock, type DesignBlock } from '@core/designBlocks';
import type { ProjectStore } from '../store';

const MAX_FILE = 16 * 1024 * 1024;

/**
 * The design blocks kept on this computer (brief 166, S3f), one JSON file each in the data folder's `blocks/`: saved from one
 * project, placed in any. The only code that reads or writes those files.
 */
export class DesignBlocks {
  readonly folder: string;

  constructor(dataDir: string) {
    this.folder = join(dataDir, 'blocks');
    mkdirSync(this.folder, { recursive: true });
  }

  private file = (id: string) => join(this.folder, `${id}.json`);

  /** Every block kept, newest first, said in a few words; a file that is not one is named, never thrown away. */
  list(): { blocks: ReturnType<typeof blockSummary>[]; unreadable: string[]; folder: string } {
    const blocks: ReturnType<typeof blockSummary>[] = [], unreadable: string[] = [];
    for (const name of readdirSync(this.folder).filter((item) => item.endsWith('.json')).sort()) {
      try { blocks.push(blockSummary(this.read(join(this.folder, name)))); } catch { unreadable.push(name); }
    }
    blocks.sort((a, b) => b.savedAt.localeCompare(a.savedAt) || a.name.localeCompare(b.name));
    return { blocks, unreadable, folder: this.folder };
  }

  private read(path: string): DesignBlock {
    if (statSync(path).size > MAX_FILE) throw new Error('A design block file is at most 16 MB.');
    const block = readDesignBlock(JSON.parse(readFileSync(path, 'utf8')));
    if (`${block.id}.json` !== path.slice(this.folder.length + 1)) throw new Error('A block file is named after its id.');
    return block;
  }

  get(id: string): DesignBlock {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !existsSync(this.file(id))) throw new Error(`There is no design block ${id}. list_design_blocks lists them.`);
    return this.read(this.file(id));
  }

  /** A block kept under an id of its own: its name's, with -2, -3 … when that is taken, or the id given to replace that block. */
  save(block: DesignBlock, replace?: string): DesignBlock {
    let id = replace ?? blockSlug(block.name);
    if (replace) this.get(replace);
    else for (let k = 2; existsSync(this.file(id)); k++) id = `${blockSlug(block.name)}-${k}`;
    const kept = readDesignBlock({ ...block, id });
    const text = JSON.stringify(kept, null, 1);
    if (text.length > MAX_FILE) throw new Error('A design block is at most 16 MB: its pictures make it too large.');
    const temp = `${this.file(id)}.tmp`;
    writeFileSync(temp, text);
    renameSync(temp, this.file(id));
    return kept;
  }

  remove(id: string): { removed: string } {
    this.get(id);
    rmSync(this.file(id));
    return { removed: id };
  }
}

/** The symbols named in the open project, kept as a block. */
export function saveDesignBlock(store: ProjectStore, blocks: DesignBlocks, input: { ids: string[]; name: string; description?: string; replace?: string }): ReturnType<typeof blockSummary> {
  return blockSummary(blocks.save(designBlockOf(store.project, store.lookup, input.ids, { name: input.name, description: input.description }), input.replace));
}

/** A kept block placed on a page of the open project: one Undo step. */
export function placeDesignBlock(blocks: DesignBlocks, run: (command: Command) => Record<string, unknown>, input: { id: string; boardId?: string; sheetId?: string; at?: { x: number; y: number } }): Record<string, unknown> {
  return run({ type: 'schematic.block.place', block: blocks.get(input.id), ...(input.boardId ? { boardId: input.boardId } : {}), ...(input.sheetId ? { sheetId: input.sheetId } : {}), ...(input.at ? { at: input.at } : {}) });
}
