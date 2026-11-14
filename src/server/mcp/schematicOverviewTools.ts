import { z } from 'zod';
import type { Command } from '@core/commands';
import { MAX_OVERVIEW_COORDINATE, schematicOverviewNodeKeys, schematicOverviewPositions } from '@core/schematicOverview';
import type { McpContext, ToolRegistrar } from '../mcp';

const positionsSchema = z.record(z.string(), z.object({ x: z.number().min(-MAX_OVERVIEW_COORDINATE).max(MAX_OVERVIEW_COORDINATE), y: z.number().min(-MAX_OVERVIEW_COORDINATE).max(MAX_OVERVIEW_COORDINATE) }).strict().nullable());

export function registerSchematicOverviewTools(tool: ToolRegistrar, { store }: McpContext, run: (command: Command) => Record<string, unknown>): void {
  tool('get_schematic_overview_layout', { description: 'Read saved System Overview drawing positions, canonical node keys and the current projectId. Keys are board:<existing board ID>, actuators, batteries and modules. Missing positions use the standard lane layout. These are diagram positions, never physical poses, PCB placements or electrical connections.' }, () => ({ projectId: store.project.id, positions: schematicOverviewPositions(store.project), nodeKeys: schematicOverviewNodeKeys(store.project) }));
  tool('set_schematic_overview_layout', {
    description: 'Arrange System Overview in one undo step. A nonempty positions map patches only the supplied node keys; null removes one saved override. An empty map resets the whole arrangement to standard lanes. Give projectId from get_schematic_overview_layout to reject a project switch. Optional expected entries compare the raw saved position, or null if absent, before applying any change; expected keys must also appear in positions. This protects a moved node without blocking edits to other nodes. All targets must still exist; x/y are absolute diagram coordinates between -100000 and 100000. This does not move physical parts or change PCB/net data.',
    write: true,
    input: {
      projectId: z.string().optional(),
      positions: positionsSchema,
      expected: positionsSchema.optional(),
    },
  }, (args) => run({ type: 'overview.layout.set', ...args }));
}
