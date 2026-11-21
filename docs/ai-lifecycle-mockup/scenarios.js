// Fixtures for the lifecycle design preview. Deployment records and measurements are simulated.
window.robotStudioAiLifecycle = {
  stages: [
    { id: 'prepare', label: 'Prepare', description: 'Bring a model into the project or train a new version.' },
    { id: 'optimize', label: 'Optimize', description: 'Compare size, quality and speed before choosing a release.' },
    { id: 'target', label: 'Choose target', description: 'Check where this version can run and how the robot reaches it.' },
    { id: 'deploy', label: 'Deploy', description: 'Verify the runtime, installed version and service health.' },
    { id: 'test', label: 'Test', description: 'Try a sample input and inspect the model output.' },
    { id: 'monitor', label: 'Monitor', description: 'See health, timing, errors and sampled events.' },
  ],
  models: [
    {
      id: 'status-light',
      title: 'Status light classifier',
      task: 'Image classification',
      format: 'ONNX',
      purpose: 'Reads a picture of a status lamp and returns its colour for the robot’s code.',
      prepare: {
        origin: 'Bundled Robot Studio example',
        version: 'v1.2.0',
        status: 'ready',
        steps: [
          { label: 'Choose source', status: 'done', detail: 'Start from the included ONNX artifact. A training job is optional for a pre-trained model.' },
          { label: 'Inspect inputs and outputs', status: 'done', detail: 'A 32 × 32 RGB image in, a green or amber score out.' },
          { label: 'Try the reference samples', status: 'done', detail: 'The app has an offline CPU test for the bundled green and amber lamp images.' },
        ],
      },
      optimize: {
        status: 'optional',
        description: 'Retain the original artifact as a baseline. Export a smaller variant when a measured target needs it.',
        steps: [
          { label: 'Keep the baseline', status: 'done', detail: 'Compare against the same inputs, expected labels and runtime settings.' },
          { label: 'Prepare a target variant', status: 'optional', detail: 'Try a smaller supported precision if memory or latency is over budget.' },
          { label: 'Check the quality change', status: 'pending', detail: 'Record accuracy and model size beside the benchmark before selecting a release.' },
        ],
      },
      samples: [
        { id: 'green', title: 'Green lamp', type: 'image', input: 'Included sample image of a green status light', output: 'Green', icon: 'green' },
        { id: 'amber', title: 'Amber lamp', type: 'image', input: 'Included sample image of an amber status light', output: 'Amber', icon: 'amber' },
      ],
    },
    {
      id: 'voice',
      title: 'Voice command transcription',
      task: 'Speech to text',
      format: 'ONNX',
      purpose: 'Turns a short voice clip into written words for a separate command parser.',
      prepare: {
        origin: 'Example speech checkpoint',
        version: 'v0.1.0',
        status: 'ready',
        steps: [
          { label: 'Choose source', status: 'ready', detail: 'Use a speech checkpoint or select the output of a training run.' },
          { label: 'Check audio and vocabulary', status: 'pending', detail: 'Confirm the input sample rate, language, audio adapter and tokenizer.' },
          { label: 'Validate a short clip', status: 'pending', detail: 'Compare the transcript to known words before the robot uses it.' },
        ],
      },
      optimize: {
        status: 'optional',
        description: 'Compare supported speech variants on the same clips and record transcription quality and latency.',
        steps: [
          { label: 'Choose validation clips', status: 'ready', detail: 'Include everyday background noise and different speakers.' },
          { label: 'Compare variants', status: 'pending', detail: 'Measure startup, memory and time to return the transcript.' },
        ],
      },
      samples: [
        { id: 'turn-left', title: 'Turn left', type: 'audio', input: 'Example recording of “turn left”', output: 'turn left', icon: 'audio' },
        { id: 'battery', title: 'Check battery', type: 'audio', input: 'Example recording of “check battery”', output: 'check battery', icon: 'audio' },
      ],
    },
  ],
  targets: [
    {
      id: 'onboard',
      label: 'On the robot',
      detail: 'Inference runs on a board in the robot and can work without a network round trip.',
      route: { source: 'Robot sensor', transport: 'Local input', endpoint: 'U2 · Vision computer', output: 'Result to robot code' },
      candidates: [
        {
          id: 'U2',
          title: 'U2 · Raspberry Pi Zero 2 W',
          compatibility: 'candidate',
          basis: 'Linux camera computer in Hexapod H1. Check the target architecture, runtime and free memory.',
          memory: '512 MB installed · board specs',
          performance: 'Benchmark required on this board',
        },
        {
          id: 'U1',
          title: 'U1 · ESP32 gait controller',
          compatibility: 'blocked',
          basis: 'This version requires an ONNX runtime. The gait controller has no compatible runtime configured.',
          memory: 'Free memory unknown',
          performance: 'Runtime mismatch',
        },
      ],
      deployment: {
        status: 'blocked',
        version: null,
        deployedAt: null,
        verifiedAt: null,
        steps: [
          { label: 'Reach the board', status: 'blocked', detail: 'Connect to the configured device and check its OS and architecture.' },
          { label: 'Check runtime and benchmark', status: 'pending', detail: 'Measure per-inference time and memory with the chosen artifact and representative input.' },
          { label: 'Install and verify', status: 'pending', detail: 'Compare the checksum read from the board, then load the version using the target runtime.' },
        ],
      },
      monitoring: { stats: [], samples: [] },
    },
    {
      id: 'lan',
      label: 'Personal computer',
      detail: 'The robot sends a request over Wi-Fi and receives the result from a service on your computer.',
      route: { source: 'Robot sensor', transport: 'Wi-Fi · local API', endpoint: 'Studio workstation', output: 'Response to robot code' },
      candidates: [
        {
          id: 'workstation',
          title: 'Studio workstation',
          compatibility: 'candidate',
          basis: 'An example workstation service with the expected input and output API.',
          memory: '64 MB peak · demo sample',
          performance: '17 ms p95 inference · demo sample',
        },
      ],
      deployment: {
        status: 'healthy',
        version: 'v1.2.0',
        deployedAt: '21 Nov 2026 · 10:34 UTC',
        verifiedAt: '21 Nov 2026 · 10:36 UTC',
        steps: [
          { label: 'Start the local service', status: 'done', detail: 'The workstation loads the staged artifact and reports its version.' },
          { label: 'Verify from the robot network', status: 'done', detail: 'Check that the intended robot can reach the API and that the response matches the model contract.' },
          { label: 'Confirm the active revision', status: 'done', detail: 'Compare the version and artifact checksum returned by the service with the release record.' },
        ],
      },
      monitoring: {
        stats: [
          { label: 'Inference latency', value: '17 ms p95', source: 'Demo model timing' },
          { label: 'Request latency', value: '31 ms p95', source: 'Demo Wi-Fi round trip' },
          { label: 'Peak memory', value: '64 MB', source: 'Demo service sample' },
          { label: 'Errors', value: '0 / 120', source: 'Demo sampled requests' },
        ],
        samples: [
          { time: '10:36:18 UTC', event: 'Health check passed', detail: 'Workstation reported v1.2.0 and the expected checksum.' },
          { time: '10:36:12 UTC', event: 'Test result returned', detail: 'Green · 26 ms round trip. The preview stores the label and timing.' },
          { time: '10:34:07 UTC', event: 'Release activated', detail: 'The workstation began serving v1.2.0.' },
        ],
      },
    },
    {
      id: 'cloud',
      label: 'Cloud server',
      detail: 'Inference runs behind a configured HTTPS API that the robot can reach over the Internet.',
      route: { source: 'Robot sensor', transport: 'Internet · HTTPS API', endpoint: 'Cloud inference service', output: 'Response to robot code' },
      candidates: [
        {
          id: 'cloud-service',
          title: 'Cloud inference service',
          compatibility: 'unknown',
          basis: 'Confirm the service’s request schema, authentication, runtime and connectivity from the robot.',
          memory: 'Check service limits',
          performance: 'Benchmark the request round trip',
        },
      ],
      deployment: {
        status: 'ready',
        version: null,
        deployedAt: null,
        verifiedAt: null,
        steps: [
          { label: 'Review the service', status: 'ready', detail: 'Select the endpoint, runtime and credential reference. Confirm what sensor data it may receive.' },
          { label: 'Stage and publish', status: 'pending', detail: 'Use the configured deployment provider to stage the exact version and review changes before publishing.' },
          { label: 'Verify response and health', status: 'pending', detail: 'Send an approved sample through the API and read back the active revision and service health.' },
        ],
      },
      monitoring: { stats: [], samples: [] },
    },
  ],
};
