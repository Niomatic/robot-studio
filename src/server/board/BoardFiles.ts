import { copyFileSync, writeFileSync } from 'node:fs';
import { boardById } from '@core/boards';
import { boardGuideHtml, boardMap, boardPlans, type MakeFormat } from '@core/build';
import type { BoardRelease, KicadService, ReleaseResult } from '../kicad/KicadService';
import type { ProjectStore } from '../store';
import type { BoardService } from './BoardService';
import { zipFiles } from './zip';

/** A board's formats a person or an agent asks for one at a time (brief 211): those of a board house, an assembler, another EDA program. */
export type BoardFileFormat = Extract<MakeFormat, 'gerber' | 'odb' | 'ipc2581' | 'netlist' | 'kicad' | 'assembly'>;
export const BOARD_FILE_FORMATS: BoardFileFormat[] = ['gerber', 'odb', 'ipc2581', 'netlist', 'kicad', 'assembly'];

/**
 * The files a circuit board is made from, each written where it is asked to go. KiCad writes them from the native
 * board — its own Gerbers with the pours filled, ODB++, IPC-2581, its project; without KiCad the studio's own Gerber
 * writer gives the Gerbers, and the rest is refused with what it needs. The parts list and the positions are the
 * studio's own tables either way.
 */
export class BoardFiles {
  constructor(private store: ProjectStore, private board: BoardService, private kicad: KicadService) {}

  async write(boardId: string | undefined, format: BoardFileFormat, path: string): Promise<{ format: BoardFileFormat; path: string; warnings: string[] }> {
    if (!BOARD_FILE_FORMATS.includes(format)) throw new Error(`"${format}" is not a board's format: ${BOARD_FILE_FORMATS.join(', ')}.`);
    const id = boardById(this.store.project, boardId).id;
    if (format === 'assembly') {
      const { tables, warnings } = await this.board.fabricationFiles(id);
      // Beside the tables an assembly house takes, the page a person solders it by hand from (brief 214).
      const { project, lookup } = this.store;
      const plan = boardPlans(project, lookup).boards.find((b) => b.id === id)!;
      const guide = boardGuideHtml(project.name, plan, boardMap(project, lookup, id), new Date().toISOString().slice(0, 10));
      writeFileSync(path, zipFiles({ 'bom.csv': tables['bom.csv'], 'positions.csv': tables['positions.csv'], 'assembly-guide.html': guide }));
      return { format, path, warnings };
    }
    const kicad = await this.kicad.status();
    if (!kicad.available || !kicad.supported) {
      if (format !== 'gerber') throw new Error(`${format === 'kicad' ? 'A KiCad project' : format === 'odb' ? 'ODB++' : format === 'netlist' ? 'The IPC-D-356 netlist' : 'IPC-2581'} is written by KiCad, which is not found (${kicad.error ?? 'KiCad 9 or newer is needed'}). The Gerbers can be written without it.`);
      const { gerbers, warnings } = await this.board.fabricationFiles(id);
      writeFileSync(path, zipFiles(gerbers));
      return { format, path, warnings: ['KiCad is not found: these are the studio\'s own Gerbers, without the copper pours KiCad fills.', ...warnings] };
    }
    const { files, warnings } = await this.kicad.release(id, [format as BoardRelease]);
    copyFileSync(files[format as BoardRelease]!, path);
    return { format, path, warnings };
  }

  /**
   * What KiCad writes of a board beside the studio's own files, for the build folder: every release file in one job,
   * or nothing — with why — when KiCad is not found.
   */
  async kicadFiles(boardId: string): Promise<ReleaseResult> {
    const kicad = await this.kicad.status();
    if (!kicad.available || !kicad.supported) return { files: {}, warnings: [`KiCad is not found (${kicad.error ?? 'KiCad 9 or newer is needed'}): only the studio's own Gerbers were written — no ODB++, IPC-2581, test netlist or KiCad project.`] };
    return this.kicad.release(boardId, ['gerber', 'odb', 'ipc2581', 'netlist', 'kicad']);
  }
}
