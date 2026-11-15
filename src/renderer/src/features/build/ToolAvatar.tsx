import { AppWindow, Camera, ChartLine, Cpu, Disc3, Download, Gamepad2, Globe, Lightbulb, Rocket, SquareTerminal, Wrench, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { ExtensionIcon } from '@core/extensions';
import type { Extension } from '@core/types';

/** The icon an extension wears, by the name the project gives it. */
export const EXTENSION_ICON: Record<ExtensionIcon, LucideIcon> = {
  app: AppWindow,
  gamepad: Gamepad2,
  terminal: SquareTerminal,
  chip: Cpu,
  disc: Disc3,
  download: Download,
  wrench: Wrench,
  camera: Camera,
  chart: ChartLine,
  globe: Globe,
  rocket: Rocket,
  lamp: Lightbulb,
};

/** An extension as an app is seen: its own picture, or its icon on a tile of its colour. */
export function ToolAvatar({ extension, size = 52 }: { extension: Pick<Extension, 'icon' | 'color' | 'imageDataUrl' | 'title'>; size?: number }) {
  const Icon = EXTENSION_ICON[extension.icon as ExtensionIcon] ?? AppWindow;
  // The colour is the project's own (data, like a part's): everything around it comes from the tokens.
  const style = { width: size, height: size, borderRadius: size * 0.24, ...(extension.color ? { '--tool': extension.color } : {}) } as CSSProperties;
  return (
    <span className="bd-avatar" style={style} aria-hidden>
      {extension.imageDataUrl ? <img src={extension.imageDataUrl} alt="" draggable={false} /> : <Icon size={size * 0.5} strokeWidth={1.7} />}
    </span>
  );
}
