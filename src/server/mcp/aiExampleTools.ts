import { z } from 'zod';
import { STATUS_LIGHT_SAMPLES } from '@core/ai/statusLight';
import type { StatusLightExample } from '../ai/StatusLightExample';
import type { ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

export function registerAiExampleTools(tool: ToolRegistrar, example: StatusLightExample): void {
  tool(
    'add_ai_example',
    {
      description: 'Add Robot Studio’s bundled Status light classifier to the project, or open the existing copy. It is a small ONNX example for two synthetic images of green and amber lights. The model is copied from the app without a download. Use run_ai_example to test it on this computer.',
      write: true,
      input: { name: z.string().trim().min(1).max(80).optional() },
    },
    (a) => example.add('mcp', a.name),
  );

  tool(
    'run_ai_example',
    {
      description: 'Run the project’s bundled Status light classifier on its green or amber sample image with ONNX Runtime on this computer’s CPU. Returns the predicted label, the two class scores, and measured execution details.',
      input: { id: z.string().describe('The example model’s ID or name in the project'), sample: z.enum(STATUS_LIGHT_SAMPLES) },
    },
    (a) => settleWithin(example.run(a.id, a.sample, 'mcp'), 'Running the Status light classifier', 'get_ai_runtime'),
  );
}
