import type { FilamentSettings } from '@core/materialSettings';
import type { Compensation, GenericPrinter, SlicerChoices, SlicerPrinter, SlicerSetup, SlicerVendor } from '@core/slicing';
import type { PrintSettings } from '@core/types';
import type { LocatedSlicer } from './SlicerLocator';

/** A printer model of a vendor in the nozzle variant meant: what a slicer's profiles are asked for. */
export type Pick3 = Pick<SlicerSetup, 'vendor' | 'model' | 'variant'>;

/** One part to slice, in no slicer's words: each slicer lays the part's settings over its profiles in its own. */
export interface SliceJob {
  /** The printer's own profiles in the slicer — or, for a printer without them, the printer itself: a generic profile is made of it. */
  setup: SlicerSetup | GenericPrinter;
  /** A filament profile that goes with those profiles; for a generic profile, one of the slicer's filament templates. */
  filament: string;
  /** The part, already turned onto the bed. */
  stl: string;
  /** The G-code file to write. */
  out: string;
  /** The part's own print settings: a setting it leaves out is the profile's. */
  print?: PrintSettings;
  /** What the printer's calibration for the part's material comes to, as this slicer is told it. */
  compensation?: Compensation;
  /** The printer's own setting for the part's material — temperatures, flow, fan, retraction — laid over the filament profile. A slicer that does not know it ignores it, and its options say what it did lay. */
  filament_settings?: FilamentSettings;
  /** The bed plate said to be on the printer: a slicer that names plates slices for it, and for no other. */
  plate?: string;
  onProgress?: (share: number, text: string) => void;
  signal?: AbortSignal;
}

/** What a slice comes back with: what the slicer warned of, what was laid over its profiles in its own words, and the bed plate the file is for where it names one. */
export interface Sliced {
  warnings: string[];
  options?: string[];
  plate?: string;
}

/**
 * A slicer, ready to be asked: which printers it has profiles of and which profiles go together, and one part to
 * slice. Each answers out of its own files — nothing of a profile is kept here. PrusaSlicer's is the app's own
 * (PrusaSlicer.ts); another slicer's comes with its add-on, through the host contract (src/server/addons/host.ts).
 */
export interface SlicerEngine {
  /** Every maker whose printers the slicer has profiles for, with their printer models and nozzle variants. */
  vendors(): SlicerVendor[];
  /** The printer profiles of a model and variant, each with the bed it says the printer has. */
  printers(pick: Pick3): Promise<SlicerPrinter[]>;
  /** The print profiles that go with a printer profile, each with the filament profiles it may be used with. */
  choices(pick: Pick3 & { printer: string }): Promise<SlicerChoices>;
  /** Slices one part into G-code; rejects with what the slicer refused. */
  slice(job: SliceJob): Promise<Sliced>;
}

/** A slicer's engine together with where its program was found. */
export interface SlicerProgram extends SlicerEngine {
  readonly located: LocatedSlicer;
}
