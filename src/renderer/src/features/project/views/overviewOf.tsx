import type { ComponentType, ReactNode } from 'react';
import type { ModuleDef } from '@core/types';
import { ModuleView } from './ModuleView';
import type { FolderNode, PackageFile } from '../treeModel';
import { AssemblyOverview } from './AssemblyOverview';
import { AssetOverview } from './AssetOverview';
import type { OverviewProps } from './blocks';
import { BoardOverview } from './BoardOverview';
import { CodeOverview } from './CodeOverview';
import { ConnectionsOverview } from './ConnectionsOverview';
import { ControlsOverview } from './ControlsOverview';
import { ExtensionsOverview } from './ExtensionsOverview';
import { JointsOverview } from './JointsOverview';
import { MotionOverview } from './MotionOverview';
import { NetsOverview } from './NetsOverview';
import { PictureOverview } from './PictureOverview';
import { ProjectOverview } from './ProjectOverview';
import { SchematicOverview } from './SchematicOverview';
import { TargetsOverview } from './TargetsOverview';
import { WiresOverview } from './WiresOverview';

/** The view of each kind of file the manifest names. */
const BY_KIND: Record<string, ComponentType<OverviewProps>> = {
  assembly: AssemblyOverview,
  mates: JointsOverview,
  wires: WiresOverview,
  motion: MotionOverview,
  nets: NetsOverview,
  schematic: SchematicOverview,
  pcb: BoardOverview,
  targets: TargetsOverview,
  code: CodeOverview,
  controls: ControlsOverview,
  connections: ConnectionsOverview,
  extensions: ExtensionsOverview,
  'extension-file': ExtensionsOverview,
  model: AssetOverview,
  picture: PictureOverview,
  'project-cover': PictureOverview,
};

/** Files of a plain kind ("data") that still have a view: the electrical side's own. */
const BY_PATH: Record<string, ComponentType<OverviewProps>> = {
  'electrical/boards.json': SchematicOverview,
  'electrical/schematic/appearance.json': SchematicOverview,
  'electrical/schematic/overview.json': SchematicOverview,
  'electrical/schematic/wires.json': SchematicOverview,
};

/**
 * How a file is shown when it is picked: what it means, not its text. Null for a file this window
 * has no view of — it is then shown as itself. A function, not a component: the views it returns keep their identity.
 */
export function overviewOf(file: PackageFile, def: ModuleDef | undefined, root: FolderNode): ((props: OverviewProps) => ReactNode) | null {
  if (file.kind === 'manifest') return (props) => <ProjectOverview {...props} root={root} />;
  if (file.holds === 'module') return def ? () => <ModuleView def={def} /> : null;
  if (file.kind === 'code' && !(file.controller && file.file)) return null;
  const View = BY_KIND[file.kind] ?? BY_PATH[file.path];
  return View ? (props) => <View {...props} /> : null;
}
