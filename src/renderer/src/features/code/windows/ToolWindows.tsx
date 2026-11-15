import { useCode } from '../ide/codeStore';
import type { Controller } from '../ide/controllers';
import type { Side } from '../ide/toolWindows';
import type { Problem } from '../ide/useMarkers';
import { AgentWindow } from './AgentWindow';
import { BookmarksWindow } from './BookmarksWindow';
import { BuildWindow } from './BuildWindow';
import { FindWindow } from './FindWindow';
import { ProblemsWindow } from './ProblemsWindow';
import { ProjectWindow } from './ProjectWindow';
import { RobotWindow } from './RobotWindow';
import { RunWindow } from './RunWindow';
import { SerialWindow } from './SerialWindow';
import { StructureWindow } from './StructureWindow';

/** The tool window open on one side of the place, if any. */
export function ToolWindows({ side, controllers, controller, markers }: { side: Side; controllers: Controller[]; controller: Controller | null; markers: Problem[] }) {
  const id = useCode((s) => s.open[side]);
  switch (id) {
    case 'project':
      return <ProjectWindow controllers={controllers} />;
    case 'structure':
      return <StructureWindow />;
    case 'bookmarks':
      return <BookmarksWindow />;
    case 'problems':
      return <ProblemsWindow markers={markers} />;
    case 'find':
      return <FindWindow />;
    case 'build':
      return <BuildWindow controller={controller} />;
    case 'run':
      return <RunWindow />;
    case 'serial':
      return <SerialWindow controller={controller} />;
    case 'robot':
      return <RobotWindow controller={controller} />;
    case 'agent':
      return <AgentWindow />;
    default:
      return null;
  }
}
