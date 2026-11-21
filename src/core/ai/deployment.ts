import { isLanAiDestination, isLocalAiDestination, type AiDestination } from './destinations';
import type { StatusLightSample } from './statusLight';

export interface DeploymentRequest {
  id: string;
  destinationId: string;
  projectId?: string;
  projectPath?: string;
}

export interface DeploymentRelease {
  version: string;
  sha256: string;
  deployedAt: string;
  verifiedAt: string;
  runtime: string;
}

export interface DeploymentSample {
  at: string;
  /** Time to the warm inference process and back, including IPC. */
  latencyMs?: number;
  error?: string;
  source?: 'probe' | 'api';
}

export interface DeploymentRequests {
  succeeded: number;
  failed: number;
  lastAt?: string;
}

export interface DeploymentState {
  status: 'idle' | 'deploying' | 'serving' | 'stopped' | 'unreachable';
  modelId: string;
  destinationId: string;
  release?: DeploymentRelease;
  monitoring: boolean;
  samples: DeploymentSample[];
  endpoint?: string;
  requests?: DeploymentRequests;
  problem?: string;
}

export interface StatusLightPrediction {
  label: 'Green' | 'Amber';
  scores: Record<StatusLightSample, number>;
  at: string;
  latencyMs: number;
  version: string;
  sha256: string;
}

export interface DeploymentTest extends StatusLightPrediction {
  sample: StatusLightSample;
  transport?: 'http';
}

export function supportsLocalDeployment(target: AiDestination): boolean {
  return isLocalAiDestination(target) && supportsOnnx(target);
}

export function supportsDeployment(target: AiDestination): boolean {
  return supportsLocalDeployment(target) || (isLanAiDestination(target) && supportsOnnx(target));
}

function supportsOnnx(target: AiDestination): boolean {
  const runtime = target.runtime?.trim().toLowerCase();
  return (!runtime || runtime === 'onnx runtime' || runtime === 'onnxruntime')
    && (!target.formats?.length || target.formats.includes('onnx'));
}
