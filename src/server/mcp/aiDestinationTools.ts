import { z } from 'zod';
import { AI_DESTINATION_ACCESS, AI_DESTINATION_ID, AI_DESTINATION_ID_HELP, AI_DESTINATION_KINDS, listAiDestinations, selectedAiDestination } from '@core/ai/destinations';
import { AI_FORMATS } from '@core/ai/models';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';

const definition = z.strictObject({
  id: z.string().regex(AI_DESTINATION_ID).describe(`${AI_DESTINATION_ID_HELP} Keep the ID when editing a destination. This computer is built in.`),
  name: z.string().max(80),
  kind: z.enum(AI_DESTINATION_KINDS),
  access: z.enum(AI_DESTINATION_ACCESS).describe('Use local only for an address-free workstation on this computer. Use declared to describe a destination without connecting to it.'),
  runtime: z.string().max(80).optional(),
  address: z.string().max(256).optional().describe('A board, hostname or endpoint. Do not include credentials, query parameters or fragments.'),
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
