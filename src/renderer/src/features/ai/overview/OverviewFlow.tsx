import { Flowchart, type FlowNode, type FlowTone } from '../lifecycle/Flowchart';
import { OverviewFlowArt } from './OverviewFlowArt';
import type { OverviewRouteId } from './overviewRoutes';
import './overviewFlow.css';

export type OverviewInput = 'vision' | 'voice';

const inputs = {
  vision: { title: 'Robot camera', subtitle: 'Capture a frame', data: 'Image', result: 'Light colour' },
  voice: { title: 'Robot microphone', subtitle: 'Capture a voice clip', data: 'Audio', result: 'Transcript' },
} satisfies Record<OverviewInput, { title: string; subtitle: string; data: string; result: string }>;

const targets = {
  onboard: { title: 'Onboard controller', subtitle: 'Runs on the robot’s board', tag: 'AI model', tone: 'blue' },
  computer: { title: 'Personal computer', subtitle: 'Local inference', tag: 'AI model', tone: 'cyan' },
  cloud: { title: 'Cloud host', subtitle: 'Runs on a remote server', tag: 'AI model', tone: 'violet' },
  api: { title: 'Online AI service', subtitle: 'Calls a hosted model', tag: 'Provider API', tone: 'amber' },
} satisfies Record<OverviewRouteId, { title: string; subtitle: string; tag: string; tone: FlowTone }>;

export function OverviewFlow({ input, route, playing }: {
  input: OverviewInput;
  route: OverviewRouteId;
  playing: boolean;
}) {
  const source = inputs[input];
  const nodes: FlowNode[] = [
    {
      id: 'input', title: source.title, subtitle: source.subtitle, tag: 'Sensor input', tone: 'blue', link: source.data,
      art: <OverviewFlowArt kind={input} />,
    },
    {
      id: 'runtime', ...targets[route], link: source.result,
      art: <OverviewFlowArt kind={route} />,
    },
    {
      id: 'result', title: 'Robot receives the result', subtitle: input === 'voice' ? 'Text for the controller' : 'Light colour for the controller',
      tag: 'Robot logic', tone: 'green', art: <OverviewFlowArt kind="result" input={input} />,
    },
  ];

  return (
    <div className="ai-overview-flow" data-playing={playing}>
      <Flowchart label={`${source.title} through ${targets[route].title} to the robot’s controller`}
        mode="route" nodes={nodes} active="runtime" playing={playing} />
    </div>
  );
}
