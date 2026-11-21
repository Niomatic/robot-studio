import type { AiDestination } from '@core/ai/destinations';

export const OVERVIEW_ROUTE_IDS = ['onboard', 'computer', 'cloud', 'api'] as const;
export type OverviewRouteId = typeof OVERVIEW_ROUTE_IDS[number];

interface OverviewRoute {
  label: string;
  short: string;
  description: string;
  kind: AiDestination['kind'];
  connection: string;
  model: string;
  action: string;
  setup: string;
}

export const OVERVIEW_ROUTES: Record<OverviewRouteId, OverviewRoute> = {
  onboard: {
    label: 'Onboard board',
    short: 'On the robot',
    description: 'Run the model near the robot’s sensors and actuators. Choose a board with enough memory and a compatible runtime.',
    kind: 'board',
    connection: 'Local sensors and controls',
    model: 'A model packaged for the board',
    action: 'Set up onboard',
    setup: 'Save the board and runtime for your deployment workflow.',
  },
  computer: {
    label: 'Personal computer',
    short: 'Offload to your PC',
    description: 'Run the model on this computer. Deploy the Status light classifier as a private Wi-Fi or Ethernet API to receive frames from the robot.',
    kind: 'workstation',
    connection: 'Local process or authenticated LAN API',
    model: 'Your model on this computer',
    action: 'Open local setup',
    setup: 'Reading runtime availability for this computer.',
  },
  cloud: {
    label: 'Cloud host',
    short: 'Offload to a server',
    description: 'Deploy your model to a server when it needs more memory or compute. The robot sends inputs to your endpoint and receives predictions.',
    kind: 'other',
    connection: 'HTTPS to your endpoint',
    model: 'Your model on a server you set up',
    action: 'Set up cloud host',
    setup: 'Save a cloud or custom host. Provision the server and deploy the model through your hosting tools.',
  },
  api: {
    label: 'Online API',
    short: 'Use a provider model',
    description: 'Send a request to an existing AI service for tasks like speech recognition or vision. The provider hosts the model and returns a result.',
    kind: 'api',
    connection: 'HTTPS to the provider API',
    model: 'A model hosted by the provider',
    action: 'Set up an API',
    setup: 'Save the API endpoint for the robot’s integration and configure authentication there.',
  },
};
