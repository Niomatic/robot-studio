import { expect, it } from 'vitest';
import { netHoverCss } from './netHover';

it('greys every net but the one under the pointer, on every layer, and lifts that one (brief 176)', () => {
  const css = netHoverCss('N1');
  expect(css).toContain('.trace:not([data-net-id="N1"])');
  expect(css).toContain('[data-pad]:not([data-net-id="N1"]) .pad');
  expect(css).toContain('[data-via]:not([data-net-id="N1"])');
  expect(css).toContain('.pcb-workspace svg [data-net-id="N1"] { opacity: 1 !important; }');
  // A net id is quoted, never let out of its selector.
  expect(netHoverCss('a"b\\c')).toContain('[data-net-id="a\\"b\\\\c"]');
});
