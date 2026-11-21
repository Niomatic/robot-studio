import { Bookmark, FileSearch, Folder, GitBranch, Hammer, ListTree, Play, Sparkles, TriangleAlert, Unplug, Bot, type LucideIcon } from 'lucide-react';
import type { CodeTool } from '@core/types';

/**
 * The tool windows of the Code place, as JetBrains has them (brief 116): each docks on one side,
 * opens and closes with its key or its stripe button, and one per side is open at a time.
 */

export type ToolId = CodeTool;
export type Side = 'left' | 'bottom' | 'right';

export interface ToolWindow {
  id: ToolId;
  name: string;
  icon: LucideIcon;
  side: Side;
  /** The key that opens it, as the keymap writes it. */
  keys?: string;
  /** What it shows, in a line (the stripe's tooltip). */
  about: string;
}

export const TOOL_WINDOWS: ToolWindow[] = [
  { id: 'project', name: 'Project', icon: Folder, side: 'left', keys: 'Alt+1', about: 'The controllers and their source files' },
  { id: 'git', name: 'Git', icon: GitBranch, side: 'left', about: 'Code changes and commit history in the robot project repository' },
  { id: 'structure', name: 'Structure', icon: ListTree, side: 'left', keys: 'Alt+7', about: 'What the open file holds' },
  { id: 'bookmarks', name: 'Bookmarks', icon: Bookmark, side: 'left', keys: 'Alt+2', about: 'The lines you marked with F11' },
  { id: 'problems', name: 'Problems', icon: TriangleAlert, side: 'bottom', keys: 'Alt+6', about: "clangd's and the compiler's messages" },
  { id: 'find', name: 'Find', icon: FileSearch, side: 'bottom', keys: 'Alt+3', about: 'Results of Find in Files and Find Usages' },
  { id: 'build', name: 'Build', icon: Hammer, side: 'bottom', keys: 'Alt+0', about: 'Building and uploading: the guided steps and the compiler' },
  { id: 'run', name: 'Run', icon: Play, side: 'bottom', keys: 'Alt+4', about: 'A Python file run on this computer, or files deployed to a Raspberry Pi' },
  { id: 'serial', name: 'Serial', icon: Unplug, side: 'bottom', about: 'What the board prints over USB, and lines sent to it' },
  { id: 'robot', name: 'Robot', icon: Bot, side: 'right', about: 'What the open file touches: pins, motions, controls' },
  { id: 'agent', name: 'Agent', icon: Sparkles, side: 'right', about: 'What agents changed in the code since you last looked' },
];

export const toolWindow = (id: ToolId): ToolWindow => TOOL_WINDOWS.find((t) => t.id === id)!;
export const isToolId = (id: string): id is ToolId => TOOL_WINDOWS.some((t) => t.id === id);
