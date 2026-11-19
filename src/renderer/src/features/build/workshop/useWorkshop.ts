import { useEffect } from 'react';
import { EMPTY_WORKSHOP, type Workshop } from '@core/workshop';
import { request, useApp } from '@/state/store';

/**
 * The machines of this computer's workshop (brief 174). The window asks for them once, the first time something
 * shows them, and is told by the server whenever they change — also when an agent changes them.
 */
export function useWorkshop(): Workshop {
  const workshop = useApp((s) => s.workshop);
  useEffect(() => {
    if (workshop) return;
    void request<Workshop>('workshop.get').then((got) => {
      if (got && !useApp.getState().workshop) useApp.setState({ workshop: got });
    });
  }, [workshop]);
  return workshop ?? EMPTY_WORKSHOP;
}
