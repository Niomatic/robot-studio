import type { AiTask } from '@core/ai/types';

interface Capability {
  title: string;
  description: string;
  pipelines: readonly { id: string; label: string }[];
}

export const CAPABILITIES: Record<AiTask, Capability> = {
  vision: {
    title: 'Vision',
    description: 'Identify images or locate objects.',
    pipelines: [
      { id: 'image-classification', label: 'Image classification' },
      { id: 'object-detection', label: 'Object detection' },
      { id: 'image-segmentation', label: 'Segmentation' },
      { id: 'depth-estimation', label: 'Depth estimation' },
    ],
  },
  speech: {
    title: 'Voice recognition',
    description: 'Turn spoken audio into text.',
    pipelines: [
      { id: 'automatic-speech-recognition', label: 'Speech to text' },
      { id: 'audio-classification', label: 'Audio classification' },
      { id: 'text-to-speech', label: 'Text to speech' },
    ],
  },
  policy: {
    title: 'Robot motion',
    description: 'Use or train a movement policy.',
    pipelines: [
      { id: 'robotics', label: 'Robotics' },
      { id: 'reinforcement-learning', label: 'Reinforcement learning' },
    ],
  },
  language: {
    title: 'Language & text',
    description: 'Interpret and generate text.',
    pipelines: [
      { id: 'text-generation', label: 'Text generation' },
      { id: 'image-text-to-text', label: 'Vision and language' },
    ],
  },
  other: { title: 'Other model', description: 'Bring in a model for another task.', pipelines: [] },
};

export interface TaskExample {
  input: string;
  output: string;
}

interface ModelSummary {
  key: string;
  title: string;
  task: AiTask;
  source: string;
  note: string;
  requirement: string;
  example?: TaskExample;
}

export type ModelChoice = ModelSummary & (
  | { kind: 'example' | 'training'; pipeline: string; badge: string }
  | { kind: 'hub' | 'reference'; repo: string; pipeline?: string; badge?: string; library?: string; downloads?: number; datasets?: string[] }
);

export const STATUS_LIGHT: ModelChoice = {
  kind: 'example', key: 'status-light', title: 'Status light classifier', task: 'vision', pipeline: 'image-classification', source: 'Studio example',
  note: 'Read the colour of a status light and report green or amber.',
  example: { input: 'Included photo of a green light', output: 'Green' },
  requirement: 'Run the included images here with ONNX Runtime on your CPU.',
  badge: 'Offline example',
};

export const RECOMMENDED_MODELS: readonly ModelChoice[] = [
  STATUS_LIGHT,
  {
    kind: 'hub', key: 'mobilenet', title: 'MobileNetV2', repo: 'onnxmodelzoo/mobilenetv2-10',
    task: 'vision', pipeline: 'image-classification', source: 'ONNX Model Zoo',
    note: 'Suggest the main subject in a photo using 1,000 everyday ImageNet categories.',
    example: { input: 'Photo of a bicycle', output: 'Bicycle label with a score' },
    requirement: 'Import the ONNX graph and inspect its tensors. Testing a picture requires image preprocessing and a label map.',
    badge: 'Image adapter needed',
  },
  {
    kind: 'hub', key: 'ssd-mobilenet', title: 'SSD MobileNet V1', repo: 'onnxmodelzoo/ssd_mobilenet_v1_12',
    task: 'vision', pipeline: 'object-detection', source: 'ONNX Model Zoo',
    note: 'Find several objects in one photo and draw labelled boxes using COCO categories.',
    example: { input: 'Photo of a person on a bicycle', output: 'Boxes for the person and bicycle' },
    requirement: 'Import the ONNX graph and inspect its tensors. A picture test requires image preprocessing and conversion of the output boxes.',
    badge: 'Image adapter needed',
  },
  {
    kind: 'reference', key: 'segformer', title: 'SegFormer B0', repo: 'nvidia/segformer-b0-finetuned-ade-512-512',
    task: 'vision', pipeline: 'image-segmentation', source: 'NVIDIA',
    note: 'Label parts of a scene pixel by pixel using ADE20K categories such as floor, wall and furniture.',
    example: { input: 'Photo of a room', output: 'Separate pixel masks for the floor, walls and furniture' },
    requirement: 'The published checkpoint uses Transformers with an image processor and mask postprocessing.',
    badge: 'Segmentation runtime needed',
  },
  {
    kind: 'reference', key: 'whisper', title: 'Whisper Tiny', repo: 'onnx-community/whisper-tiny',
    task: 'speech', pipeline: 'automatic-speech-recognition', source: 'ONNX Community',
    note: 'Transcribe a recording of someone speaking in one of Whisper’s supported languages.',
    example: { input: 'Recording of “turn left”', output: 'The words “turn left”' },
    requirement: 'A speech test requires audio preprocessing, encoder and decoder routing, and a tokenizer.',
    badge: 'Speech adapter needed',
  },
  {
    kind: 'training', key: 'walk', title: 'Walk at commanded velocity',
    task: 'policy', pipeline: 'robotics', source: 'Isaac Lab',
    note: 'Train a walking policy from your robot and simulate it.',
    example: { input: 'Target speed and robot state', output: 'Joint targets for the next step in simulation' },
    requirement: 'Use a generated walking task with the Isaac Lab add-on. You can also import a compatible policy from files.',
    badge: 'Train from this robot',
  },
  {
    kind: 'reference', key: 'smollm', title: 'SmolLM2-135M-Instruct', repo: 'HuggingFaceTB/SmolLM2-135M-Instruct',
    task: 'language', pipeline: 'text-generation', source: 'Hugging Face',
    note: 'Generate short English responses, rewrites or summaries from text instructions.',
    example: { input: 'Text asking to shorten a status message', output: 'A shorter draft of the message' },
    requirement: 'Text generation requires a supported tokenizer and generation runtime.',
    badge: 'Text runtime needed',
  },
];

export function pipelineLabel(task: AiTask, pipeline?: string): string {
  return (CAPABILITIES[task].pipelines.find((entry) => entry.id === pipeline)?.label ?? pipeline?.replaceAll('-', ' ')) || CAPABILITIES[task].title;
}

export type ModelSource = 'recommended' | 'hub' | 'local';

export function repositoryQuery(query: string): string | null {
  const match = /^(?:https:\/\/huggingface\.co\/)?([a-z0-9][\w.-]*\/[a-z0-9][\w.-]*)\/?$/i.exec(query.trim());
  return match?.[1] ?? null;
}
