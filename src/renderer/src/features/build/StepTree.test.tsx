import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { StepTree } from './StepTree';
import type { TreeNode } from './stepTreeModel';

it('opens the assembly sequence and identifies the step shown by the player', () => {
  const children = Array.from({ length: 12 }, (_, index) => ({
    block: 'assemble-steps', label: `Assembly step ${index + 1}`, assemblyStep: index,
  }));
  const nodes: TreeNode[] = [{ block: 'assemble-steps', label: 'The steps', children }];
  const html = renderToStaticMarkup(<StepTree nodes={nodes} currentAssemblyStep={7} onPick={() => {}} />);
  expect(html).toContain('aria-expanded="true"');
  expect(html).toContain('title="Assembly step 8" aria-current="step"');
  expect(html).toContain('Assembly step 12');
  expect(html.match(/aria-current="step"/g)).toHaveLength(1);
});
