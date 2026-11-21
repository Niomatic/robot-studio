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

export type ModelChoice =
  | { kind: 'example' | 'training'; key: string; title: string; task: AiTask; pipeline: string; source: string; note: string; requirement: string; badge: string }
  | { kind: 'hub' | 'reference'; key: string; repo: string; title: string; task: AiTask; pipeline?: string; gated?: boolean; source: string; note: string; requirement: string; badge?: string };

export const STATUS_LIGHT: ModelChoice = {
  kind: 'example', key: 'status-light', title: 'Status light classifier', task: 'vision', pipeline: 'image-classification', source: 'Studio example',
  note: 'Classify green and amber lights in two included images.',
  requirement: 'Run the included images here with ONNX Runtime on your CPU.',
  badge: 'Offline example',
};

export const RECOMMENDED_MODELS: readonly ModelChoice[] = [
  STATUS_LIGHT,
  {
    kind: 'hub', key: 'mobilenet', title: 'MobileNetV2', repo: 'onnxmodelzoo/mobilenetv2-10',
    task: 'vision', pipeline: 'image-classification', source: 'ONNX Model Zoo',
    note: 'Predict a class for the main subject of an image.',
    requirement: 'Import the ONNX graph and inspect its tensors. Testing a picture requires image preprocessing and a label map.',
    badge: 'Image adapter needed',
  },
  {
    kind: 'hub', key: 'ssd-mobilenet', title: 'SSD MobileNet V1', repo: 'onnxmodelzoo/ssd_mobilenet_v1_12',
    task: 'vision', pipeline: 'object-detection', source: 'ONNX Model Zoo',
    note: 'Locate objects with labelled bounding boxes.',
    requirement: 'Import the ONNX graph and inspect its tensors. A picture test requires image preprocessing and conversion of the output boxes.',
    badge: 'Image adapter needed',
  },
  {
    kind: 'reference', key: 'whisper', title: 'Whisper Tiny', repo: 'onnx-community/whisper-tiny',
    task: 'speech', pipeline: 'automatic-speech-recognition', source: 'ONNX Community',
    note: 'Transcribe multilingual speech into text.',
    requirement: 'A speech test requires audio preprocessing, encoder and decoder routing, and a tokenizer.',
    badge: 'Speech adapter needed',
  },
  {
    kind: 'training', key: 'walk', title: 'Walk at commanded velocity',
    task: 'policy', pipeline: 'robotics', source: 'Isaac Lab',
    note: 'Train a walking policy from your robot and simulate it.',
    requirement: 'Use a generated walking task with the Isaac Lab add-on. You can also import a compatible policy from files.',
    badge: 'Train from this robot',
  },
  {
    kind: 'reference', key: 'smollm', title: 'SmolLM2-135M-Instruct', repo: 'HuggingFaceTB/SmolLM2-135M-Instruct',
    task: 'language', pipeline: 'text-generation', source: 'Hugging Face',
    note: 'Generate short text responses from instructions.',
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
