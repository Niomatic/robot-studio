import { AppWindow, BookOpen, Box, CircuitBoard, CodeXml, Cog, Cpu, Gamepad2, Image, LayoutGrid, MessageSquareText, Package, Play, Workflow, Wrench, Zap, type LucideIcon } from 'lucide-react';
import type { Category } from '@core/types';
import { CATEGORY_ICON } from '@/ui/CategoryIcon';

interface Look {
  glyph?: LucideIcon;
  /** A colour token: the side of the robot the folder holds. */
  tone: string;
}

/** Each standard folder of the package (docs/project-format.md) with the sign of what it holds, in the colour of that side of the robot. */
const STANDARD: Record<string, Look> = {
  mechanical: { glyph: Cog, tone: 'var(--group-structure)' },
  'mechanical/motions': { glyph: Play, tone: 'var(--group-motion)' },
  electrical: { glyph: Zap, tone: 'var(--group-electronics)' },
  'electrical/schematic': { glyph: Workflow, tone: 'var(--group-electronics)' },
  'electrical/schematic/pictures': { glyph: Image, tone: 'var(--group-electronics)' },
  'electrical/pcb': { glyph: CircuitBoard, tone: 'var(--group-electronics)' },
  code: { glyph: CodeXml, tone: 'var(--folder-code)' },
  controls: { glyph: Gamepad2, tone: 'var(--group-control)' },
  agent: { glyph: MessageSquareText, tone: 'var(--note)' },
  extensions: { glyph: LayoutGrid, tone: 'var(--folder-apps)' },
  custom: { glyph: Wrench, tone: 'var(--make)' },
  guides: { glyph: BookOpen, tone: 'var(--make)' },
  library: { glyph: Package, tone: 'var(--accent)' },
  assets: { glyph: Image, tone: 'var(--text-2)' },
  'assets/models': { glyph: Box, tone: 'var(--text-2)' },
};

/** A folder's look: a standard folder by its path; a controller's folder under code, an app's under extensions, a category's under library. */
export function folderLook(path: string): Look {
  const known = STANDARD[path];
  if (known) return known;
  const [top, inner] = path.split('/');
  if (top === 'code' && inner) return { glyph: Cpu, tone: 'var(--folder-code)' };
  if (top === 'extensions' && inner) return { glyph: AppWindow, tone: 'var(--folder-apps)' };
  if (top === 'library' && inner) return { glyph: CATEGORY_ICON[inner as Category] ?? Package, tone: 'var(--accent)' };
  return { tone: 'var(--text-3)' };
}

/**
 * A folder that says what is in it (brief 110): a folder in the colour of its side of the robot, with
 * that side's sign cut out of its front — a gear for the mechanics, a bolt for the electrics, brackets
 * for the code. Drawn, not a picture: it follows both themes and stays sharp at any size.
 */
export function FolderIcon({ path, size = 20 }: { path: string; size?: number }) {
  const { glyph: Glyph, tone } = folderLook(path);
  return (
    <svg className="folder-icon" width={size} height={size} viewBox="0 0 24 24" style={{ color: tone }} aria-hidden>
      <path d="M1.5 5.5A1.5 1.5 0 0 1 3 4h5.4a1.5 1.5 0 0 1 1.1.5l1.6 1.8H21a1.5 1.5 0 0 1 1.5 1.5v11.7A1.5 1.5 0 0 1 21 21H3a1.5 1.5 0 0 1-1.5-1.5Z" fill="currentColor" fillOpacity={0.5} />
      <path d="M1.5 9A1.5 1.5 0 0 1 3 7.5h18A1.5 1.5 0 0 1 22.5 9v10.5A1.5 1.5 0 0 1 21 21H3a1.5 1.5 0 0 1-1.5-1.5Z" fill="currentColor" />
      {Glyph && <Glyph x={5.75} y={8.25} size={12.5} strokeWidth={2.5} className="folder-glyph" />}
    </svg>
  );
}
