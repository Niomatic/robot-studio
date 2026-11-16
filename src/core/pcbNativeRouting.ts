import type { DrcFinding } from './boardCircuit';
import type { PcbCopperLayer } from './pcbConfiguration';
import type { PcbTrace, PcbVia, Vec2 } from './types';

export type PcbRoutingBehavior = 'shove' | 'walkaround' | 'highlight';
export type NativeCopperGesture = 'slide' | 'drag';
export type NativeRouteMode = 'single' | 'differential' | 'tune-length' | 'tune-pair' | 'tune-skew';
export interface NativeRouteTuning { target: number; tolerance: number; spacing: number; minAmplitude: number; maxAmplitude: number }
/** Native centerline path measurements in mm; pair length is max(P,N), skew is P−N. */
export interface NativeRouteMeasurements {
  mode: NativeRouteMode;
  positiveNetId?: string;
  negativeNetId?: string;
  length?: number;
  positiveLength?: number;
  negativeLength?: number;
  skew?: number;
  target?: number;
  tolerance?: number;
  tuningStatus?: 'too-short' | 'too-long' | 'tuned';
}
export type NativeRouteOperation = 'move' | 'fix' | 'via' | 'back' | 'flip' | 'configure' | 'cancel';
export interface NativeRouteCandidate {
  status: 'routing' | 'idle' | 'blocked';
  activeLayer?: PcbCopperLayer;
  traces: (PcbTrace & { sourceId?: string; net: string })[];
  vias: (PcbVia & { sourceId?: string; net: string })[];
  heads?: { layer: PcbCopperLayer; netId: string; width: number; points: Vec2[] }[];
  measurements?: NativeRouteMeasurements;
}
export interface NativeRouteReply {
  sessionId: string;
  gesture?: NativeCopperGesture;
  source: { projectId: string; boardId?: string; revision: number; catalogHash: string };
  candidate: NativeRouteCandidate;
  ok?: boolean;
  stale?: boolean;
  problems?: DrcFinding[];
}
export interface NativeRouterStatus { available: boolean; path?: string; version?: string; sourceCommit?: string; error?: string; modes?: NativeRouteMode[]; keepouts?: boolean; netClasses?: boolean; editing?: NativeCopperGesture[] }
