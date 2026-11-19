/** What a program does to the material: lays it down (a printer), takes it away (a mill, a router, a laser), or neither as far as can be told. */
export type ToolpathProcess = 'additive' | 'subtractive' | 'unknown';

/** How a segment is drawn: a move through the air (a travel, a rapid), or work — a bead laid, a cut made. */
export const TRAVEL = 0;
export const WORK = 1;

export type Vec3 = [number, number, number];
export interface Box3 {
  min: Vec3;
  max: Vec3;
}

/** One kind of move of a program: a feature a slicer names ("External perimeter"), a cut, a rapid. */
export interface ToolpathFeature {
  name: string;
  /** True for what lays or removes material; false for travels and rapids. */
  work: boolean;
  segments: number;
  length_mm: number;
  time_s: number;
}

/**
 * A G-code program as the machine runs it: every move as a straight segment (arcs are cut into short ones), in the
 * order and at the time it happens. Segment i runs from point i to point i+1; everything is in millimetres, in the
 * machine's coordinates, Z up. Typed arrays, so that it can be handed to a worker or the graphics card as it is.
 */
export interface Toolpath {
  process: ToolpathProcess;
  count: number;
  /** count + 1 points, x y z each. */
  points: Float32Array;
  /** TRAVEL or WORK, per segment. */
  kind: Uint8Array;
  /** Index into `features`, per segment. */
  feature: Uint8Array;
  /** The tool each segment is made with: a printer's extruder, a mill's cutter, by number. */
  tool: Uint8Array;
  /** The layer (a printer) or depth level (a mill) each segment belongs to: index into `layerZ`. */
  layer: Uint32Array;
  /** A printed bead's width and height, mm; 0 for anything else. */
  width: Float32Array;
  height: Float32Array;
  /** The time at the end of each segment, seconds from the start of the program. */
  time: Float32Array;
  /** The line of the file each segment comes from, counted from 0. */
  line: Uint32Array;
  /** Where each line starts in the file's bytes; one more entry than there are lines (the end of the file). */
  lineStart: Uint32Array;
  features: ToolpathFeature[];
  /** The height of each layer (or depth level), and its first segment: the segments of layer i are layerFirst[i] … layerFirst[i+1] − 1. */
  layerZ: Float32Array;
  layerFirst: Uint32Array;
  /** Where the work is (beads or cuts); where the part is — the work but the printer's start and end code, its purge line —; and where anything moves. */
  bounds: { work: Box3 | null; part: Box3 | null; all: Box3 | null };
  /** The tools (a printer's extruders, a mill's cutters) the work is done with, by number. */
  tools: number[];
  /** A cutter's diameter by tool number, where the program's comments say it ("(T1 D=6. …)"). */
  toolDiameters: Record<number, number>;
  totals: {
    lines: number;
    /** The time the simulation plays: the slicer's own estimate spread over the moves where the file has its progress marks (M73), else the time at the commanded feeds. */
    time_s: number;
    /** The time at the commanded feeds, without acceleration. */
    feed_time_s: number;
    /** The slicer's own estimate, as the file says it. */
    slicer_time_s?: number;
    /** Filament pushed, net of retractions (mm of filament). */
    filament_mm: number;
    work_mm: number;
    travel_mm: number;
  };
  /** Where `time` comes from. */
  timeSource: 'slicer' | 'feed';
  /** What the interpreter met and did not act on as the machine would, in words. */
  notes: string[];
}

/** A G-code file the studio may show and simulate (brief 211): a slice it made of a part, or a file the person picked. */
export interface ToolpathSource {
  /** What the window fetches the file by: /gcode/<token>. */
  token: string;
  /** What it is, in a few words: the part's name, or the file's. */
  title: string;
  file: string;
  path: string;
  bytes: number;
  from: 'slice' | 'file';
  /** A slice: the part, the machine of the workshop it is for, the slicer and profiles, when it was made, and whether the part or the printer's setup changed since. */
  moduleId?: string;
  machine?: string;
  slicer?: string;
  profiles?: string;
  at?: string;
  stale?: boolean;
}
