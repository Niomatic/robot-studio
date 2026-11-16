import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { normalizePcbZone } from '@core/pcbZones';
import type { BoardZonesController } from './useBoardZones';
import { BoardZonesDraft } from './BoardZonesDraft';

function findVertex(node: ReactNode): ReactElement<any> | undefined {
  let result: ReactElement<any> | undefined;
  Children.forEach(node, (child) => { if (result || !isValidElement(child)) return; const element = child as ReactElement<any>; result = element.props['data-zone-vertex'] === '0:0' ? element : findVertex(element.props.children); });
  return result;
}

it('applies or cancels from the actual focused SVG vertex handler, which the window button guard skips', () => {
  const zone = normalizePcbZone({ id: 'Z1', netId: 'GND', layer: 'top', polygon: { outer: [[1, 1], [10, 1], [10, 10], [1, 10]] } });
  const finish = vi.fn(async () => {}), cancel = vi.fn(), movePoint = vi.fn();
  const zones = { draft: { region: { kind: 'zone', value: zone }, expected: zone, mode: 'vertices', ring: null }, finish, cancel, movePoint } as unknown as BoardZonesController;
  const tree = BoardZonesDraft({ zones, cursor: null, scale: 10, toBoard: () => [0, 0] }), vertex = findVertex(tree)!;
  expect(vertex.props.role).toBe('button');
  const event = (key: string) => ({ key, preventDefault: vi.fn(), stopPropagation: vi.fn(), shiftKey: false });
  const enter = event('Enter'); vertex.props.onKeyDown(enter);
  expect(finish).toHaveBeenCalledOnce(); expect(enter.preventDefault).toHaveBeenCalledOnce(); expect(enter.stopPropagation).toHaveBeenCalledOnce();
  vertex.props.onKeyDown(event('ArrowRight')); expect(movePoint).toHaveBeenCalledWith(0, 0, [1.5, 1]);
  const escape = event('Escape'); vertex.props.onKeyDown(escape);
  expect(cancel).toHaveBeenCalledOnce(); expect(escape.stopPropagation).toHaveBeenCalledOnce();
});
