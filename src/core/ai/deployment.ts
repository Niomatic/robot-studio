import { isLocalAiDestination, type AiDestination } from './destinations';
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
}

export interface DeploymentState {
  status: 'idle' | 'deploying' | 'serving' | 'stopped' | 'unreachable';
  modelId: string;
  destinationId: string;
  release?: DeploymentRelease;
  monitoring: boolean;
  samples: DeploymentSample[];
  problem?: string;
}

export interface DeploymentTest {
  sample: StatusLightSample;
  label: 'Green' | 'Amber';
  scores: Record<StatusLightSample, number>;
  at: string;
  latencyMs: number;
  version: string;
  sha256: string;
}

export function supportsLocalDeployment(target: AiDestination): boolean {
  const runtime = target.runtime?.trim().toLowerCase();
  return isLocalAiDestination(target)
    && (!runtime || runtime === 'onnx runtime' || runtime === 'onnxruntime')
    && (!target.formats?.length || target.formats.includes('onnx'));
}
