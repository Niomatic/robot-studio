import type { GenericPrinter, SlicerChoices, SlicerPrinter, SlicerSetup, SlicerVendor } from '@core/slicing';
import type { LocatedSlicer } from './SlicerLocator';

/** A printer model of a vendor in the nozzle variant meant: what a slicer's profiles are asked for. */
export type Pick3 = Pick<SlicerSetup, 'vendor' | 'model' | 'variant'>;

export interface SliceJob {
  /** The printer's own profiles in the slicer — or, for a printer without them, the printer itself: a generic profile is made of it. */
  setup: SlicerSetup | GenericPrinter;
  /** A filament profile that goes with those profiles; for a generic profile, one of the slicer's filament templates. */
  filament: string;
  /** The part, already turned onto the bed. */
  stl: string;
  /** The G-code file to write. */
  out: string;
  /** What the part's own settings and the printer's calibration lay over the profiles, in the slicer's own words. */
  options: string[];
  /** The bed plate said to be on the printer: a slicer that knows plates slices for it, and for no other. */
  plate?: string;
  onProgress?: (share: number, text: string) => void;
  signal?: AbortSignal;
}

/**
 * A slicer as Robot Studio uses one: asked which printers it has profiles of and which profiles go together,
 * and given one part to slice. Each program answers out of its own files — nothing of a profile is kept here.
 */
export interface SlicerProgram {
  readonly located: LocatedSlicer;
  /** Every maker whose printers the slicer has profiles for, with their printer models and nozzle variants. */
  vendors(): SlicerVendor[];
  /** The printer profiles of a model and variant, each with the bed it says the printer has. */
  printers(pick: Pick3): Promise<SlicerPrinter[]>;
  /** The print profiles that go with a printer profile, each with the filament profiles it may be used with. */
  choices(pick: Pick3 & { printer: string }): Promise<SlicerChoices>;
  /** Slices one part into G-code. Resolves with what the slicer warned of — and the bed plate it sliced for, where it needs one named; rejects with what it refused. */
  slice(job: SliceJob): Promise<{ warnings: string[]; plate?: string }>;
}
