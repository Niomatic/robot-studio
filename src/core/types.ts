/**
 * Robot Studio — project schema.
 *
 * Conventions: millimetres, degrees, Z-up right-handed world, Euler XYZ rotations.
 * Everything in this file is plain JSON-serialisable data.
 */

import type { DrawingSetup } from './drawing/setup';
import type { MakingGuideRef } from './makingGuides';
import type { PartPurchase } from './purchases';
import type { ComputeProfile } from './compute';
import type { TrainingRun } from './ai/training';
import type { LearningTask } from './ai/tasks';
import type { AiModel } from './ai/types';
import type { AiDestination } from './ai/destinations';
import type { Annotation } from './annotations';
import type { DriveBase } from './drivebase';
import type { ActuatorProfile } from './actuators';
import type { SimulationSensor } from './sensors';
import type { DeployTarget } from './deploy';
import type { SolidDef } from './solid';
import type { PcbEngineeringSpec } from './pcbEngineeringSpec';
import type { PcbRoutingRules } from './pcbRoutingRules';
import type { PcbNetClasses } from './pcbNetClasses';
import type { PcbKeepout, PcbZone, PcbZoneFill } from './pcbZones';
import type { PcbTeardrops } from './pcbTeardrops';
import type { PcbStitching } from './pcbStitching';
import type { PcbGraphic, PcbMaskSettings } from './pcbGraphics';
import type { PcbPadOverrides } from './pcbPadOverrides';
import type { PcbScopedRule } from './pcbScopedRules';
import type { SchematicSymbol } from './symbols';
import type { ElectricalRole, SchematicList, SchematicSection } from './electricalRole';
import type { SchematicAppearance, SchematicAppearanceGroup } from './schematicAppearance';
import type { SchematicOverviewLayout } from './schematicOverview';
import type { SchematicWire } from './schematicWires';
import type { SchematicNote } from './schematicNotes';
import type { SchematicFrame, SchematicTitleBlock } from './schematicFrame';
import type { SheetShape } from './schematicShapes';
import type { PcbCopperLayer, PcbStackup, PcbRuleOverrides, PcbMountingHole } from './pcbConfiguration';
import type { PcbOutline } from './pcbOutline';
import type { PcbUnits } from './pcbUnits';
import type { PcbViewSettings } from './pcbView';
import type { RobotView } from './robotView';
import type { SectionView } from './view/section';
import type { PcbFootprint } from './pcbFootprint';
import type { SchematicErcSettings } from './schematicErcSettings';
import type { SchematicBus } from './schematicBuses';
import type { SymbolEdits } from './schematicSymbolEdits';
import type { SettingValues } from './settings';
export type { PcbCopperLayer } from './pcbConfiguration';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export const PROJECT_FORMAT = 'robot-studio/1';

// ───────────────────────────── Geometry ─────────────────────────────

/** Emissive surfaces represent visible lamp faces; they add no scene lights. */
export type MaterialKind = 'metal' | 'plastic' | 'rubber' | 'pcb' | 'emissive';

/**
 * Declarative solid primitives. Every primitive is centred on its `position`;
 * cylinder / tube / extrude run along local +Z.
 */
export type Shape =
  | { type: 'box'; size: Vec3 }
  | { type: 'cylinder'; radius: number; height: number; radiusTop?: number }
  | { type: 'tube'; outerRadius: number; innerRadius: number; height: number }
  | { type: 'sphere'; radius: number }
  | {
      type: 'extrude';
      /** Closed outline in the XY plane (counter-clockwise). */
      points: Vec2[];
      height: number;
      /** Circular through-holes: [x, y, radius]. */
      circles?: Vec3[];
      /** Polygonal through-holes. */
      holes?: Vec2[][];
    };

export interface Primitive {
  shape: Shape;
  position?: Vec3;
  /** Euler XYZ, degrees. */
  rotation?: Vec3;
  color?: string;
  material?: MaterialKind;
}

export interface Geometry {
  primitives: Primitive[];
}

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

// ───────────────────────────── Modules ─────────────────────────────

export type Domain = 'mechanical' | 'electronic' | 'electromechanical';

/**
 * The five standard groups every robot is organised in (brief 48): the chassis, what moves
 * it, its electronics, what joins parts over a distance, and what only covers it.
 */
export type PartGroup = 'structure' | 'motion' | 'electronics' | 'wiring' | 'cover';

/** How the window draws a group: as it is, see-through, or not at all. */
export type GroupView = 'shown' | 'faded' | 'hidden';

export type Category =
  | 'bearing'
  | 'motor'
  | 'controller'
  | 'driver'
  | 'sensor'
  | 'power'
  | 'passive'
  | 'connector'
  | 'comms'
  | 'display'
  | 'fastener'
  | 'structure'
  | 'transmission'
  | 'linear'
  | 'wheel'
  | 'wire'
  | 'custom';

export const CATEGORY_LABEL: Record<Category, string> = {
  bearing: 'Bearings',
  motor: 'Motors',
  controller: 'Controllers',
  driver: 'Drivers',
  sensor: 'Sensors',
  power: 'Power',
  passive: 'Passive components',
  connector: 'Connectors',
  comms: 'Communication',
  display: 'Displays',
  fastener: 'Fasteners',
  structure: 'Structure',
  transmission: 'Transmission',
  linear: 'Linear motion',
  wheel: 'Wheels',
  wire: 'Wires',
  custom: 'Custom parts',
};

export const CATEGORY_REF_PREFIX: Record<Category, string> = {
  bearing: 'B',
  motor: 'M',
  controller: 'U',
  driver: 'DRV',
  sensor: 'S',
  power: 'PS',
  passive: 'R',
  connector: 'J',
  comms: 'RF',
  display: 'DS',
  fastener: 'F',
  structure: 'ST',
  transmission: 'T',
  linear: 'L',
  wheel: 'WH',
  wire: 'W',
  custom: 'P',
};

export type PinKind = 'power_in' | 'power_out' | 'ground' | 'io' | 'input' | 'output' | 'passive';

export interface PinDef {
  /** Unique within the module, e.g. "D13", "VIN", "GND". */
  id: string;
  name: string;
  kind: PinKind;
  /** Alternate functions: PWM, ADC, I2C_SDA, I2C_SCL, UART_TX, UART_RX, SPI_MOSI … */
  functions?: string[];
  /** Token used in firmware for this pin, e.g. "13", "A0". */
  gpio?: string;
  /** Nominal output voltage (power_out pins). */
  voltage?: number;
  /** Accepted supply range (power_in pins). */
  vmin?: number;
  vmax?: number;
  /** Preferred side on the schematic symbol: left or right; top or bottom as a symbol edit puts it (brief 166, S3c). */
  side?: 'left' | 'right' | 'top' | 'bottom';
  /** Pad position in the module footprint, mm, origin at module centre, +Y up. */
  pos?: Vec2;
  /** Which sub-component of its symbol the pin is drawn in, 1-based (brief 166, S3g); the first when absent. */
  unit?: number;
}

export type PortKind = 'shaft' | 'bore' | 'face' | 'hole' | 'axis';

/** A mechanical interface: a point and an outward direction in module space. */
export interface MechPort {
  id: string;
  kind: PortKind;
  position: Vec3;
  axis: Vec3;
  diameter?: number;
  length?: number;
  note?: string;
}

export interface Programmable {
  /** arduino-avr | esp32 | rp2040 | linux */
  platform: string;
  /** Fully-qualified board name for arduino-cli, when applicable. */
  fqbn?: string;
  logicVoltage: number;
  /** How code gets onto the chip, and what the person has to have or do for it. */
  upload?: { via: UploadVia; note: string };
}

/** usb: the board's own bootloader over a USB cable. programmer: needs an external tool. on-device: files are copied to the board's OS. */
export type UploadVia = 'usb' | 'programmer' | 'on-device';

export const UPLOAD_VIA_LABEL: Record<UploadVia, string> = {
  usb: 'USB cable, no programmer needed',
  programmer: 'External programmer required',
  'on-device': 'Copied to the board, not flashed',
};

export type SpecValue = number | string;

export interface ModuleDef {
  id: string;
  name: string;
  domain: Domain;
  category: Category;
  /** The standard group its parts are in (brief 48); from the category when absent. See core/groups.ts. */
  group?: PartGroup;
  subcategory?: string;
  description?: string;
  manufacturer?: string;
  /** Governing standard, e.g. "ISO 15", "NEMA ICS 16". */
  standard?: string;
  tags?: string[];
  /** Datasheet-style properties. Keys are snake_case with the unit as suffix. */
  specs: Record<string, SpecValue>;
  mass_g?: number;
  geometry: Geometry;
  pins?: PinDef[];
  /** The order a box symbol lays its pins out in, by pin id, each side read from its start (brief 166, S3c); the pins' own order when absent. */
  schematicPinOrder?: string[];
  /**
   * The sub-components its symbol is drawn as (brief 166, S3g), by name — as KiCad's units and Altium's parts: one part, one
   * footprint, its pins in several boxes kept in one bundle on the sheet. Two or more; a pin says which with `unit`.
   */
  units?: string[];
  /** Compact standard symbol shared by the catalog, sheet and native handoff. */
  schematicSymbol?: SchematicSymbol;
  /** Electrical inventory role, separate from mechanical groups and PCB membership. */
  electricalRole?: ElectricalRole;
  ports?: MechPort[];
  /** PCB courtyard (mm). Derived from the geometry when omitted. */
  footprint?: PcbFootprint;
  programmable?: Programmable;
  /** What a computer can carry, as its maker states it (brief 217, L1): processor, memory, accelerator, power, interfaces. core/compute.ts. */
  compute?: ComputeProfile;
  /** Simulation model of the module's motor or servo at its output shaft. */
  actuator?: ActuatorProfile;
  refPrefix?: string;
  /** A land of the board itself — a test pad — made with the board, so never on the list of what to buy (brief 159). */
  boardLand?: true;
  /** Where the definition came from. */
  source?: 'builtin' | 'library' | 'project';
  /** Present when the module was generated from a parametric template. */
  parametric?: { template: string; params: Record<string, number>; material?: string };
  /** How this part is made. Present = a custom part to manufacture; absent = a standard part to buy. */
  manufacturing?: Manufacturing;
  /**
   * Real solid geometry (a feature list replayed by the CAD kernel). When present it is
   * what is drawn, measured and exported; `geometry` then only stands in where the pure
   * core needs a rough shape (placement, quick overlap checks).
   */
  solid?: SolidDef;
  /**
   * Present = this module is a circuit board of the project as it stands in the robot (brief 181): made from that
   * board's PCB, never edited by hand. `source` names the PCB it was made from (core/boardModule.ts).
   */
  board?: { id: string; source: string };
}

export type ManufacturingProcess = '3d-print' | 'cnc' | 'laser-cut' | 'sheet-metal' | 'pcb' | 'other';

export const PROCESS_LABEL: Record<ManufacturingProcess, string> = {
  '3d-print': '3D print',
  cnc: 'CNC machining',
  'laser-cut': 'Laser cut',
  'sheet-metal': 'Sheet metal',
  pcb: 'PCB fabrication',
  other: 'Other',
};

export interface Manufacturing {
  process: ManufacturingProcess;
  material?: string;
  /** How much of the volume is material, 0–1: a 3D print's walls and infill. Mass = volume × density × fill. */
  fill?: number;
  /** Anything the maker needs to know: infill, print orientation, what to press in … */
  note?: string;
  /** General tolerance of every size that states none of its own: an ISO 2768-1 class (core/drawing/tolerance.ts). */
  tolerance?: ToleranceClass;
  /** Roughness asked of every surface that states none of its own: Ra in µm. */
  ra_um?: number;
  /** Surface treatment in words: "as printed", "black anodised". */
  finish?: string;
  /** Tolerances of single features, found by what they are (never by an index). */
  tolerances?: FeatureTolerance[];
  /** Revision of its drawing, for the maker to quote. */
  revision?: string;
  /** What it is cut from: a sheet of a thickness, a rod, a bar. A printed part has none. */
  stock?: Stock;
  /** How it is made, step by step, in the order it is done (brief 137, core/making.ts). The first step gives it its shape. */
  steps?: MakingStep[];
  /** A printed part's settings as numbers a slicer takes (brief 174, core/printing.ts). */
  print?: PrintSettings;
  /** What a person or an agent changed on its drawing (brief 211, core/drawing/setup.ts). */
  drawing?: DrawingSetup;
}

/** A direction of the part's own frame: which way of it faces the bed while it is printed. */
export type PrintDown = '-z' | '+z' | '-x' | '+x' | '-y' | '+y';
export type PrintSupports = 'none' | 'bed' | 'everywhere';
export type PrintPattern = 'gyroid' | 'grid' | 'cubic' | 'honeycomb' | 'rectilinear' | 'triangles' | 'lightning';

/**
 * How a printed part is printed, as what a slicer is told. Every field may be left out: the slicer's profile
 * then decides — but `down`, which no profile can know.
 */
export interface PrintSettings {
  /** The face that lies on the bed, as the direction of the part's own frame that points down: "-z" is as modelled. */
  down?: PrintDown;
  /** Layer height, mm. */
  layer_mm?: number;
  /** Walls (perimeters) round every layer. */
  walls?: number;
  /** Infill density, 0–1: 0.4 is 40 %. */
  infill?: number;
  pattern?: PrintPattern;
  /** none · bed: only where an overhang is above the bed · everywhere: also on the part itself. */
  supports?: PrintSupports;
  /** A brim round the first layer, mm wide. */
  brim_mm?: number;
}

/** The forms stock comes in, and what `size` then is, in mm: sheet [thickness] · rod [diameter] · tube [outer diameter, wall] · bar [width, height] · block [x, y, z]. */
export type StockForm = 'sheet' | 'rod' | 'tube' | 'bar' | 'block';

export interface Stock {
  form: StockForm;
  size: number[];
  /** Anything else of it: "cold rolled", "cast acrylic". */
  note?: string;
}

/**
 * What is done in one step of making a part. Shaping: print, laser (cut from sheet), mill, turn, saw, bend.
 * On holes: drill, ream, bore, thread, countersink, counterbore. Then: insert (something pressed or melted in),
 * deburr, finish (surface treatment), other.
 */
export type MakingOp = 'print' | 'laser' | 'mill' | 'turn' | 'saw' | 'bend' | 'drill' | 'ream' | 'bore' | 'thread' | 'countersink' | 'counterbore' | 'insert' | 'deburr' | 'finish' | 'other';

export interface MakingStep {
  op: MakingOp;
  /** What it makes and what the maker has to know, in words. */
  note?: string;
  /** The holes or shafts it works on, found by what they are; left out: whatever its kind of work applies to. */
  on?: FeatureRef[];
  /** A planned press-brake operation. Its signed angle is the change in sheet direction. */
  bend?: { angle_deg?: number; inside_radius_mm?: number };
  /** The illustrated procedure chosen by the part designer. */
  guide?: MakingGuideRef;
}

/** ISO 2768-1: fine, medium, coarse, very coarse. */
export type ToleranceClass = 'f' | 'm' | 'c' | 'v';

/**
 * The round faces of one diameter: every hole (or shaft) of `diameter` — or, with `near`,
 * only the one whose axis passes through that point of the part's own frame. Features are
 * found by what they are, never by an index, so the reference survives an edit of the part.
 */
export interface FeatureRef {
  feature: 'hole' | 'shaft';
  diameter: number;
  near?: Vec3;
}

/** What a round feature has to be: how exact, how smooth — and, when it is threaded, which thread. */
export interface FeatureTolerance extends FeatureRef {
  /** ISO 286 tolerance class: "H7" on a hole, "g6" on a shaft. */
  fit?: string;
  /** Or its limit deviations in mm: [upper, lower]. */
  limits?: [number, number];
  /** Roughness of this surface, Ra in µm. */
  ra_um?: number;
  note?: string;
  /** A metric thread, e.g. "M3" or "M8x1". Its drawing reference uses the nominal screw diameter. */
  thread?: string;
  /** How far the thread runs, mm; left out: the whole length of the feature. */
  thread_depth?: number;
}

/** How the views of a drawing are laid out: first angle (ISO, Europe and Asia) or third angle (ASME, North America). */
export type Projection = 'first' | 'third';

export type ModuleLookup = (id: string) => ModuleDef | undefined;

// ───────────────────────────── Project ─────────────────────────────

/**
 * A sub-assembly: a named group of parts (and of further sub-assemblies) inside the robot.
 * The robot itself is the root and has no Assembly record. Parts keep world coordinates;
 * an assembly has no frame of its own — moving it moves its parts.
 */
export interface Assembly {
  /** Designator; unique and immutable (A1, A2 …). */
  id: string;
  name: string;
  /** Containing sub-assembly; absent when it sits directly under the robot. */
  parentId?: string;
  description?: string;
}

export interface PartInstance {
  /** Reference designator; unique and immutable (U1, M2, B3 …). */
  id: string;
  moduleId: string;
  name: string;
  /** Actuator model for this installation, including any measured calibration. */
  actuator?: ActuatorProfile;
  /** Sub-assembly this part belongs to; absent when it sits directly under the robot. */
  assemblyId?: string;
  /** Electrical sheet membership; older PCB placements can supply it when absent. */
  boardId?: string;
  /** Drawing sheet inside its physical board; absent means that board's first sheet. */
  schematicSheetId?: string;
  /** Display-only identity for electrical overview/tree; does not change module internals. */
  schematicAppearance?: SchematicAppearance;
  /** When its electrical side (name, sheet, symbol place, avatar, connections) last changed (ISO time); absent = none recorded. */
  schematicEditedAt?: string;
  /** Its standard group, when that is not the group of its module. */
  group?: PartGroup;
  /**
   * For a wire (a hose is a kind of wire): the places it runs through, in order (at least two). Its shape is
   * drawn through them, so it follows the parts they are on when the robot moves; `position`
   * and `rotation` mean nothing for it, and it belongs to no sub-assembly. See core/routes.ts.
   */
  route?: RoutePoint[];
  /** For a wire: its own length in mm. Absent: what its route needs, with a little to spare across joints (core/wires.ts). */
  length?: number;
  position: Vec3;
  rotation: Vec3;
  /** Symbol position on the schematic sheet (parts with pins only). */
  /**
   * Where its symbol stands on its sheet; `rotation` turns a two-terminal symbol clockwise in quarter turns (brief 138),
   * `mirror` flips it left for right after the turn; `noConnect` names the pins left unconnected on purpose (their flags).
   */
  schematic?: { x: number; y: number; rotation?: 0 | 90 | 180 | 270; mirror?: true; noConnect?: string[];
    /** Where its sub-components stand (brief 166, S3g): each one's box from the first's, by its number ("2", "3" …); in a row when absent. */
    units?: Record<string, { dx: number; dy: number }> };
  visible?: boolean;
  locked?: boolean;
  /** Firmware target overrides for a controller (board variant, upload port). */
  /** How it is programmed: the board variant and port of a microcontroller; where a Linux computer's files are deployed. */
  build?: { fqbn?: string; port?: string; deploy?: DeployTarget };
}

/**
 * A place a wire passes through, on a part: one of its electrical pins (where a
 * plug sits), one of its mechanical ports, or a point given in the part's own frame (mm).
 */
export interface RoutePoint {
  partId: string;
  pin?: string;
  port?: string;
  at?: Vec3;
}

export interface PinRef {
  partId: string;
  pinId: string;
}

export interface Net {
  id: string;
  name: string;
  nodes: PinRef[];
}

export interface PortRef {
  partId: string;
  portId: string;
}

/**
 * A mate attaches part `b` to part `a`: b's port is brought onto a's port.
 * Moving `a` afterwards carries `b` (and everything mated to `b`) with it.
 */
export interface Mate {
  id: string;
  a: PortRef;
  b: PortRef;
  /** Distance along a's port axis, mm. */
  offset: number;
  /** Reverse b's axis relative to the default alignment. */
  flip: boolean;
  /** Extra rotation of b about the shared axis, degrees. */
  angle: number;
  /** Present = this mate is a joint: b keeps one freedom relative to a. */
  joint?: Joint;
}

export type JointType = 'revolute' | 'prismatic' | 'continuous';

/**
 * The one freedom a jointed mate keeps: turning about the axis of a's port (revolute,
 * or continuous, degrees, right-hand rule) or sliding along it (prismatic, mm). Values are measured
 * from the pose the mate was made in.
 */
export type Joint = {
  /** Unique label, e.g. "L1 femur". Firmware and motions refer to joints by it. */
  name: string;
  /** Where the joint stands now. */
  value: number;
  /** The part that drives it (a servo, a motor), when it is driven. */
  actuator?: string;
  /**
   * A slide only: the part that turns its motor's rotation into travel — a timing pulley on a belt, a lead screw, a
   * pinion on a rack. Its module's travel_per_rev_mm (or lead_mm) is how far the slide goes per turn of the motor.
   */
  transmission?: string;
} & (
  | { type: 'continuous'; min?: never; max?: never }
  | { type: 'revolute' | 'prismatic'; min: number; max: number }
);

/** One moment of a motion: where the joints it mentions stand at that time. */
export interface Keyframe {
  /** Seconds from the start of the motion. */
  at: number;
  /** Joint values by mate id (degrees or mm). */
  joints: Record<string, number>;
}

/** A motion: the robot's joints over time — a pose, a gesture, one cycle of a gait. */
export interface Motion {
  id: string;
  name: string;
  /** Plays again from the start when it ends (the last keyframe should then equal the first). */
  loop: boolean;
  /** In order of time. */
  keyframes: Keyframe[];
  /** The motion told as a flow: what starts it, its steps, what ends it — and the code behind each. */
  flow?: MotionFlow;
}

/** One box of a motion's flow. */
export interface FlowStep {
  /** start: what sets the motion off · step: something the robot does · end: what stops it. */
  kind: 'start' | 'step' | 'end';
  title: string;
  detail?: string;
  /** When a step is live, in seconds of the motion: from (included) to (not included). */
  span?: [number, number];
  /**
   * The lane a step runs on (brief 197): what of the robot does it — "Legs A", "Head", "Gripper". Steps on different
   * lanes run at the same time; on one lane they follow each other. A timed step without one is on the lane "Robot".
   */
  lane?: string;
  /** The joints (mate ids) the step drives: drawn on its block as their curves over its span. */
  joints?: string[];
  /** The code that does it: a file of a controller and a piece of its text. */
  code?: { partId: string; path: string; find: string };
}

/** A motion as a flow a person can follow (brief 38). The steps of a motion that loops repeat. */
export interface MotionFlow {
  steps: FlowStep[];
}

/** What an input does when it is used. */
export type ControlAction =
  /** hold: the motion plays for as long as the input is held · once: it plays once for each press. */
  | { kind: 'motion'; motion: string; mode: 'hold' | 'once' }
  /** One motor: each press moves the joint by `step` (degrees or mm). */
  | { kind: 'joint'; mate: string; step: number }
  | { kind: 'stop' }
  /**
   * Something a controller does by itself — a lamp, a sound, an algorithm of its firmware: the command it is
   * sent, and where its code handles it (a file of that controller and a piece of its text).
   */
  | { kind: 'command'; controller: string; send: string; file?: string; find?: string };

/**
 * A control (briefs 37, 80): something the robot can be told to do — play a motion, move one motor, stop, or
 * anything a controller does when it is sent a command. A key, a gamepad button or a stick may give it from the
 * window; a control without one is given over a connection only.
 */
export interface ControlLink {
  id: string;
  /** "key:KeyW" (a KeyboardEvent.code) · "pad:button:0" · "pad:axis:1-" (a stick axis and the way it is pushed). */
  input?: string;
  /** What it is called, on the key cap and in the lists: "forward", "Lamp on". */
  label?: string;
  action: ControlAction;
  /** The connection its command travels by. */
  via?: string;
}

export type ConnectionKind = 'wifi' | 'bluetooth' | 'usb' | 'internet' | 'radio' | 'other';

/** A way commands reach the robot (brief 79): Wi-Fi, Bluetooth, a cable, a server on the Internet. */
export interface Connection {
  id: string;
  name: string;
  kind: ConnectionKind;
  /** The board that listens on it. */
  controller?: string;
  note?: string;
}

/** A button of an extension: what it is called, and the one thing it does. */
export type ExtensionAction = {
  /** Unique within its extension: "run", "flash". */
  id: string;
  /** On the button: "Open the remote". */
  label: string;
  /** One line of what happens. */
  detail?: string;
  /** What the button is for, when it builds or deploys the app rather than uses it (brief 174): shown under that word. */
  role?: ExtensionRole;
} & (
  /** A file of the extension is started, by what it is: a script with its interpreter, a program as it is. */
  | { kind: 'run'; file: string; args?: string[] }
  /** A file of the extension is opened with the computer's own app for it: a page, a document. */
  | { kind: 'open'; file: string }
  /** A Python file of a controller is run on this computer, as the Code place runs it. */
  | { kind: 'code'; partId: string; path: string }
);

/** What a button of an app does besides using it: makes the app from its sources, or puts it where it runs. */
export type ExtensionRole = 'build' | 'deploy';

/** Where an app made for a robot runs (brief 174): this computer, a server (a site, a service), or a phone or tablet. */
export type ExtensionPlatform = 'desktop' | 'server' | 'mobile';

/**
 * An extension (brief 133): something made for this robot that runs on the person's computer and is not the
 * program of a board — a control panel, the installer of one board, a script that builds its system image. Its
 * files are kept as they are in the project's `extensions/<id>/` folder; the Build place shows it as an app with
 * its buttons.
 */
export interface Extension {
  /** Names it and its folder: lowercase letters, digits and "-". */
  id: string;
  title: string;
  description?: string;
  /** One of EXTENSION_ICONS (core/extensions.ts). */
  icon?: string;
  /** Its accent, "#rrggbb". */
  color?: string;
  /** A picture of its own in place of the icon: a PNG, JPEG or WebP data URL, kept as a file in the package. */
  imageDataUrl?: string;
  /** What it is for, when it is for one thing: a part (a board), a control. Neither = the robot as a whole. */
  partId?: string;
  controlId?: string;
  /** Where it runs; absent = this computer (desktop). */
  platform?: ExtensionPlatform;
  /** Its files, from its own folder, with forward slashes. Their bytes are on disk, not in the project. */
  files: string[];
  actions: ExtensionAction[];
}

export type PcbSide = 'top' | 'bottom';

export interface PcbPlacement {
  x: number;
  y: number;
  /** Degrees, counter-clockwise seen from the top. */
  rotation: number;
  side: PcbSide;
  /** Freeze footprint position, rotation and mount side until explicitly unlocked. */
  locked?: boolean;
}

export interface PcbTrace {
  id: string;
  netId: string;
  layer: PcbCopperLayer;
  width: number;
  points: Vec2[];
}

/** A through plated hole that joins every enabled copper layer of one net. */
export interface PcbVia {
  id: string;
  netId: string;
  at: Vec2;
  /** Hole and copper diameter, mm. */
  drill: number;
  diameter: number;
  /** The via stitching that placed it (a free via joined to its net's pours), absent for routing vias. */
  stitch?: string;
}

/** PCB coordinates: mm, origin at the board's top-left corner, +Y down. */
export interface Pcb {
  units?: PcbUnits;
  width: number;
  height: number;
  placements: Record<string, PcbPlacement>;
  traces: PcbTrace[];
  vias: PcbVia[];
  /** Omitted fields retain the original two-layer 1.6 mm carrier defaults. */
  stackup?: PcbStackup;
  rules?: Partial<PcbRuleOverrides>;
  holes?: PcbMountingHole[];
  /** Explicit calculation assumptions and rail budgets; physical qualification is separate. */
  engineering?: PcbEngineeringSpec;
  /** Explicit differential-pair identities and path length/skew targets. */
  routing?: PcbRoutingRules;
  netClasses?: PcbNetClasses;
  zones?: PcbZone[];
  keepouts?: PcbKeepout[];
  zoneFill?: PcbZoneFill;
  /**
   * When KiCad fills the regions again (brief 158): absent, only when the person or an agent asks — as Altium does —
   * and the last fill stays the board's copper, out of date, until then; 'auto' after every change.
   */
  regionRebuild?: 'auto';
  /** Teardrops KiCad makes at track-to-pad and track-to-via joints during the native fill; absent = none. */
  teardrops?: PcbTeardrops;
  /** Fields of free vias that tie a net's pours on several layers together. */
  stitching?: PcbStitching[];
  /** What is printed on the silkscreen and opened in the solder mask (brief 155); absent = none. */
  graphics?: PcbGraphic[];
  /** How the mask meets pads and vias; absent = KiCad's defaults. */
  mask?: PcbMaskSettings;
  /** The board's shape (brief 159): rounded corners, an outline of its own, cutouts; absent = its rectangle. */
  outline?: PcbOutline;
  /** Pads with their own solder mask and paste (brief 159), by part and pad number; absent = the board's. */
  padOverrides?: PcbPadOverrides;
  /** Rules with a scope — nets, two net classes, layers, an area — that tighten the board's own (brief 159); absent = none. */
  scopedRules?: PcbScopedRule[];
}

export interface FirmwareFile {
  /** Controller part this file belongs to. */
  partId: string;
  path: string;
  content: string;
}

/**
 * One step of putting the robot together (brief 174), written by whoever designs it: what is done, in the order it
 * is done. The parts it names are fitted in this step; the sub-assembly it names is what it builds.
 */
export interface AssemblyStep {
  /** Stable within the project: "S1", "S2" … */
  id: string;
  /** What is done, as an instruction: "Press the bearings into the femur". */
  title: string;
  /** How, and what to watch: the order of the screws, a torque, thread-locker, a servo to centre first. */
  text?: string;
  /** The sub-assembly this step builds or works on; absent = the robot as a whole. */
  assemblyId?: string;
  /** The parts fitted in this step, by designator. */
  parts?: string[];
  /** What the builder needs in hand: "2.5 mm hex key", "soldering iron". */
  tools?: string[];
}

/** A named drawing page; electrical connectivity remains in Project.nets. */
export interface SchematicSheet {
  id: string;
  name: string;
  description?: string;
  /** When what this page draws last changed (ISO time), stamped by the command that changed it; absent = none recorded. */
  editedAt?: string;
  /** Text written on the page beside the circuit (brief 166); drawing only. */
  notes?: SchematicNote[];
  /** Lines, arrows and rectangles drawn on the page (brief 166); drawing only. */
  shapes?: SheetShape[];
  /** The page's drawing frame with the title block (brief 166); none when absent. */
  frame?: SchematicFrame;
  /** Buses drawn on the page (brief 166, S3b): nets drawn as one line; drawing only. */
  buses?: SchematicBus[];
}

/** The first board uses Project.pcb; later boards own their layout here. */
export interface Board {
  id: string;
  name: string;
  description?: string;
  /** Drawing pages only; all sheets share this board's components, nets and PCB. */
  sheets?: SchematicSheet[];
  appearance?: SchematicAppearance;
  pcb?: Pcb;
}

export interface Project {
  format: typeof PROJECT_FORMAT;
  id: string;
  name: string;
  description: string;
  /** A custom Overview image. The package keeps its bytes under assets/. */
  coverImageDataUrl?: string;
  customModules: ModuleDef[];
  assemblies: Assembly[];
  parts: PartInstance[];
  nets: Net[];
  mates: Mate[];
  motions: Motion[];
  /** Inputs linked to motions and motors. */
  controls: ControlLink[];
  /** How the built wheel joints drive the chassis in physics. */
  driveBase?: DriveBase;
  /**
   * The robot is fastened to the world — a machine bolted to a bench, an arm on a table: in physics its base is held
   * where it is built instead of standing free on the ground. Absent = it stands free.
   */
  fixedBase?: true;
  /** Explicitly modelled IMUs, joint encoders and foot contacts. */
  sensors?: SimulationSensor[];
  /** How commands reach the robot. Optional: old projects have none. */
  connections?: Connection[];
  /** Apps and tools made for this robot that run on a computer (brief 133). Optional: most projects have none. */
  extensions?: Extension[];
  /** The robot's AI models (brief 220): what the AI place makes and manages. Their files are on disk, in ai/models/<id>/. */
  aiModels?: AiModel[];
  /** Deployment destinations defined in this project. The built-in local destination is always available. */
  aiDestinations?: AiDestination[];
  /** The training runs of the project (package AI4): what each was started with, where it stands, its curves, the model it made. */
  aiRuns?: TrainingRun[];
  /** The learning tasks made from the robot (package AI5): what each is for and the files its trainer's add-on wrote, in ai/tasks/<id>/. */
  aiTasks?: LearningTask[];
  /** How the robot is put together, step by step, as its designer wrote it (brief 174); absent = only the outline the design gives. */
  assemblySteps?: AssemblyStep[];
  /** Optional procurement references and estimates for bought modules, scoped to this project. */
  purchases?: PartPurchase[];
  pcb: Pcb;
  /** Optional for old projects. First-board metadata does not duplicate Project.pcb. */
  boards?: Board[];
  /** Inherited visual defaults for electrical groups. */
  schematicAppearance?: Partial<Record<SchematicAppearanceGroup, SchematicAppearance>>;
  /** Saved diagram arrangement, independent of physical part poses and PCB placements. */
  schematicOverview?: SchematicOverviewLayout;
  /** How nets are drawn on their sheets where somebody drew them, by net id; drawing only (core/schematicWires.ts). */
  schematicWires?: Record<string, SchematicWire[]>;
  /** Nets drawn with a label at each pin where they could have been wires, by net id; drawing only (core/schematicWires.ts). */
  schematicLabels?: string[];
  /** What every page's title block says besides the robot, its board and page (brief 166). */
  titleBlock?: SchematicTitleBlock;
  /** How strict KiCad's electrical rule check is (brief 166, S3): what differs from KiCad's defaults; none when absent. */
  ercSettings?: SchematicErcSettings;
  /** How box symbols are drawn in this project (brief 166, S3c): each module's pins on their sides, in order. */
  symbolEdits?: SymbolEdits;
  /** Settings this project sets for itself, over the person's own (brief 180): only those a project may set (core/settings.ts). */
  preferences?: SettingValues;
  /** Notes the person wrote for the AI agent, and where the agent stands with them (brief 204, core/annotations.ts). */
  annotations?: Annotation[];
  firmware: FirmwareFile[];
  /** The projection method of this project's drawings; first angle when absent. */
  projection?: Projection;
  createdAt: string;
  updatedAt: string;
}

// ───────────────────────────── Derived data ─────────────────────────────

export type Severity = 'error' | 'warning' | 'info';

export interface Issue {
  severity: Severity;
  code: string;
  message: string;
  parts?: string[];
  net?: string;
  /** Where in the world the problem is (mechanical issues). */
  at?: Vec3;
  /** Where on the board the problem is (board issues), in board mm. */
  board?: Vec2;
  /** Independent PCB/schematic board this finding belongs to. */
  boardId?: string;
  /** Shared volume of an interference. */
  volume_mm3?: number;
  /** The joint (mate id) a motion problem belongs to. */
  joint?: string;
}

export interface BomLine {
  moduleId: string;
  name: string;
  category: Category;
  quantity: number;
  refs: string[];
  mass_g?: number;
  /** buy = standard part; make = custom part to manufacture. */
  sourcing: 'buy' | 'make';
  manufacturing?: Manufacturing;
}

export type Workspace = 'assembly' | 'motion' | 'controls' | 'schematic' | 'pcb' | 'code' | 'ai' | 'mechanical' | 'project' | 'build';

export const WORKSPACES: Workspace[] = ['assembly', 'motion', 'controls', 'schematic', 'pcb', 'code', 'ai', 'mechanical', 'project', 'build'];

/** The window's colours. */
export type Theme = 'dark' | 'light';

export interface UiState {
  workspace: Workspace;
  pcbView?: Partial<PcbViewSettings>;
  /** Physical board selected for PCB and control-board schematics. */
  boardId?: string | null;
  schematicSection?: SchematicSection;
  schematicSheetId?: string | null;
  /** A list page in place of a drawing: 'group' lists the section's members, 'board' the sheets of boardId. */
  schematicList?: SchematicList | null;
  /** Optional assembly filter in the dedicated actuator/battery/module inventories. */
  schematicAssemblyId?: string | null;
  selection: string[];
  /** Sub-assembly the view is drilled into; null = the whole robot. */
  focus: string | null;
  /** The motion being played in the window (its id); null = none. */
  playing: string | null;
  /** Dark or light window; remembered across restarts. */
  theme: Theme;
  /** How each standard group is drawn in the 3D view; a group not named here is shown. */
  groups: Partial<Record<PartGroup, GroupView>>;
  /** How the robot is drawn in the 3D view: projection and display style (brief 135); remembered across restarts. */
  robotView?: Partial<RobotView>;
  /** Temporary 3D inspection settings, keyed by mechanical viewport. */
  sectionViews?: Record<string, SectionView>;
}

/** The tool windows of the Code place (brief 116), as agents name them. */
export const CODE_TOOLS = ['project', 'git', 'structure', 'bookmarks', 'problems', 'find', 'build', 'run', 'serial', 'robot', 'agent'] as const;
export type CodeTool = (typeof CODE_TOOLS)[number];

export interface ActivityEntry {
  id: number;
  time: string;
  tool: string;
  summary: string;
  /** True when the call changed the project. */
  write: boolean;
  ok: boolean;
  ms: number;
  error?: string;
}
