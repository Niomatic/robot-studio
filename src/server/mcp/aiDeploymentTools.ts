import { z } from 'zod';
import { supportsDeployment } from '@core/ai/deployment';
import { aiDestinationOf, isLanAiDestination, selectedAiDestination } from '@core/ai/destinations';
import { aiModelOf } from '@core/ai/models';
import { isStatusLightExample, STATUS_LIGHT_SAMPLES } from '@core/ai/statusLight';
import type { AiDeploymentService } from '../ai/deployment/DeploymentService';
import { aiLanInterfaces } from '../ai/deployment/StatusLightLan';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

const input = {
  id: z.string().describe('AI model ID or name'),
  destinationId: z.string().optional().describe('Destination ID. Omit to use the model’s selected destination.'),
};

export function registerAiDeploymentTools(tool: ToolRegistrar, { approvals, store }: McpContext, deployments: AiDeploymentService): void {
  const resolve = (a: { id: string; destinationId?: string }) => {
    const model = aiModelOf(store.project, a.id);
    const destination = a.destinationId === undefined
      ? selectedAiDestination(store.project, model)
      : aiDestinationOf(store.project, a.destinationId);
    return { model, destination };
  };
  tool('list_ai_lan_interfaces', {
    description: 'List private IPv4 interfaces on the computer running Studio. Choose an assigned address for a Wi-Fi / LAN AI deployment.',
    input: {},
  }, () => aiLanInterfaces());
  tool('get_ai_deployment', {
    description: 'Read the state of a model at its destination, including verified release checksum and times, and recent monitoring samples if enabled. A declared destination can exist without a running service.',
    input,
  }, (a) => {
    const { model, destination } = resolve(a);
    return deployments.state(model.id, destination.id);
  });
  tool('deploy_ai_model', {
    description: 'Stage the bundled Status light classifier on this computer. A destination with lan access also opens a separate token-protected inference API on the selected interface. Requires user approval. Read its status with get_ai_deployment.',
    write: true,
    input,
  }, (a) => {
    const { model, destination } = resolve(a);
    if (!isStatusLightExample(model) || !supportsDeployment(destination)) {
      throw new Error('Local deployment currently supports the bundled Status light classifier on this computer.');
    }
    const folder = store.folderPath;
    const project = store.project.id;
    const connection = isLanAiDestination(destination)
      ? `Open an authenticated HTTP inference endpoint on ${destination.address}:${destination.port}. Devices on this trusted network can submit frames with the token shown in Studio.`
      : 'Use a process on this computer.';
    const work = approvals.require('deploy', `Deploy ${model.name} on this computer`,
      `Start ONNX for ${destination.name} with a checked copy of the bundled model. ${connection} It remains loaded until stopped or the project is closed.`)
      .then(() => {
        if (store.project.id !== project || store.folderPath !== folder) throw new Error('The project changed. Request deployment again in the current project.');
        if (JSON.stringify(aiDestinationOf(store.project, destination.id)) !== JSON.stringify(destination)) {
          throw new Error('The target changed while deployment was awaiting approval. Request approval for the current destination.');
        }
        return deployments.deploy(model.id, destination.id);
      });
    return settleWithin(work, 'Preparing the local deployment', 'get_ai_deployment');
  });
  tool('test_ai_deployment', {
    description: 'Test a verified deployment with a bundled green or amber image. For Wi-Fi / LAN targets this sends the frame over the serving HTTP endpoint. Returns scores, version and response time.',
    input: { ...input, sample: z.enum(STATUS_LIGHT_SAMPLES) },
  }, (a) => {
    const { model, destination } = resolve(a);
    return deployments.test(model.id, destination.id, a.sample);
  });
  tool('monitor_ai_deployment', {
    description: 'Enable or disable bounded health and response-time sampling of a running local AI deployment. This does not collect user input files.',
    write: true,
    input: { ...input, enabled: z.boolean() },
  }, (a) => {
    const { model, destination } = resolve(a);
    return deployments.monitor(model.id, destination.id, a.enabled);
  });
  tool('stop_ai_deployment', {
    description: 'Stop the local inference process and monitoring for a model. The last verified release remains visible in its deployment status.',
    write: true,
    input,
  }, (a) => {
    const { model, destination } = resolve(a);
    return deployments.stop(model.id, destination.id);
  });
}
