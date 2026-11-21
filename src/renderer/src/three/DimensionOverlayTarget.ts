import { createContext, type RefObject } from 'react';

/** Projected controls mount into a stable sibling of the WebGL canvas. */
export const DimensionOverlayTarget = createContext<RefObject<HTMLDivElement | null> | undefined>(undefined);
