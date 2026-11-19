import type { FoundPrinter } from '@core/discovery';
import type { PrinterLink } from '@core/printerLink';
import type { SlicerEngine } from '../slicer/program';

/**
 * The host contract (ADDON_HOST; version 1 knew printer links, version 2 also slicers): everything an add-on's
 * code may ask of the studio, and everything the studio asks of it. An add-on is one ES module that exports `activate(host)`; in it, it hands the studio a
 * driver for each thing its manifest says it provides. It gets nothing else: no project, no file of the person's,
 * no key but the one of the printer a file is being sent to. Add to this file — never change what is here — and
 * raise ADDON_HOST when an add-on has to be able to tell.
 */

/** One file to hand to a printer. */
export interface LinkSendJob {
  link: PrinterLink;
  /** What the person entered for this printer, where its link asks for a key. */
  key?: string;
  /** The printer's name, for what is said of it. */
  printer: string;
  /** The file's name: "tibia.gcode". */
  name: string;
  /** The G-code. */
  data: Uint8Array;
  /** Also tell the printer to print it. */
  start: boolean;
  /** What the file was sliced as. */
  slice: LinkSlice;
  signal: AbortSignal;
}

export interface LinkSlice {
  /** The part's material. */
  material?: string;
  /** Sliced with a generic profile, not the maker's own. */
  generic?: boolean;
  slicer?: string;
  /** The bed plate the file is for, where the slicer names one. */
  plate?: string;
}

/** A kind of printer link, as an add-on drives it. Its `kind` is one its manifest declares. */
export interface PrinterLinkDriver {
  kind: string;
  /** Hands the file over. Resolves with the file's name as the printer has it, and what the person has to know of it; rejects with why not. */
  send(job: LinkSendJob): Promise<{ file: string; note?: string }>;
  /** The printers of this kind on the local network, looked for during `waitMs`. */
  find?(waitMs: number): Promise<FoundPrinter[]>;
  /** One sentence on how a send would go, for the question the person is asked before an agent's send. */
  says?(link: PrinterLink, about: { start: boolean; slice: LinkSlice }): string | undefined;
}

/**
 * A slicer, as an add-on drives it (host contract 2). Its `id` is one its manifest declares. The studio finds the
 * slicer's program — or installs the pinned release the manifest names, after the person's yes — and asks the
 * driver what it is and to open it; the driver starts the program itself.
 */
export interface SlicerDriver {
  id: string;
  /** The version the program at `exe` says it is; undefined when it is not this slicer's program. `tmp` is a folder to write into. */
  version(exe: string, tmp: string): Promise<string | undefined>;
  /** The program, ready to be asked for its profiles and to slice. `work` is a folder of the studio's it may keep its own files in. */
  open(program: { exe: string; version: string }, work: string): SlicerEngine;
}

export interface AddonHost {
  /** The host contract's version: ADDON_HOST. */
  version: number;
  /** Gives the studio the driver of a kind of printer link the manifest declares. */
  printerLink(driver: PrinterLinkDriver): void;
  /** Gives the studio the driver of a slicer the manifest declares (since version 2). */
  slicer(driver: SlicerDriver): void;
}
