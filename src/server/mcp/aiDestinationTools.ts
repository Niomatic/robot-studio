import { z } from 'zod';
import {
  AI_DESTINATION_ACCESS, AI_DESTINATION_ID, AI_DESTINATION_ID_HELP, AI_DESTINATION_KINDS,
  AI_LAN_DEFAULT_PORT, AI_LAN_MAX_PORT, AI_LAN_MIN_PORT, listAiDestinations, selectedAiDestination,
} from '@core/ai/destinations';
import { AI_FORMATS } from '@core/ai/models';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';

const definition = z.strictObject({
  id: z.string().regex(AI_DESTINATION_ID).describe(`${AI_DESTINATION_ID_HELP} Keep the ID when editing a destination. This computer is built in.`),
  name: z.string().max(80),
  kind: z.enum(AI_DESTINATION_KINDS),
  access: z.enum(AI_DESTINATION_ACCESS).describe('Use local for this computer, lan for a personal computer serving the bundled ONNX example on a private network, or declared to record another destination.'),
  runtime: z.string().max(80).optional(),
  address: z.string().max(256).optional().describe('For lan, use the computer’s private IPv4 address. Otherwise, give a board, hostname or endpoint without credentials, query parameters or fragments.'),
  port: z.number().int().min(AI_LAN_MIN_PORT).max(AI_LAN_MAX_PORT).optional().describe(`HTTP port for lan access. Defaults to ${AI_LAN_DEFAULT_PORT}.`),
  transport: z.string().max(80).optional(),
  platform: z.string().max(80).optional(),
  formats: z.array(z.enum(AI_FORMATS)).max(AI_FORMATS.length).optional(),
});

export function registerAiDestinationTools(tool: ToolRegistrar, { store }: McpContext, run: (command: Command) => Record<string, unknown>): void {
  tool('list_ai_destinations', {
    description: 'List the project’s AI deployment destinations and each model’s selected destination. This computer is available in every project. The definitions describe where models may run. Deploy and check the model separately.',
  }, () => ({
    destinations: listAiDestinations(store.project),
    selections: (store.project.aiModels ?? []).map((model) => ({
      model: model.id,
      destination: selectedAiDestination(store.project, model).id,
    })),
  }));

  tool('define_ai_destination', {
    description: 'Define or update a project AI destination by ID. Record the board or host, runtime and supported formats. This tool saves project data without connecting to the destination.',
    write: true,
    input: { destination: definition },
  }, (args) => run({ type: 'ai.destination.set', destination: args.destination }));

  tool('select_ai_destination', {
    description: 'Choose an AI destination for a model. Give null to return to the default, This computer. This selection is separate from a board assignment in Code and does not start deployment.',
    write: true,
    input: { model: z.string().min(1), destination: z.string().regex(AI_DESTINATION_ID).nullable() },
  }, (args) => run({ type: 'ai.destination.select', ...args }));
}
