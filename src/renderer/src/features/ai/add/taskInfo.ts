import {
  AudioLines, Bot, Captions, Layers3, MessageSquareText, Mountain, Repeat2, ScanSearch, Speech, Tags, Volume2,
  type LucideIcon,
} from 'lucide-react';
import type { TaskExample } from './capabilities';

interface PipelineHelp {
  Icon: LucideIcon;
  outcome: string;
  example: TaskExample;
}

const PIPELINE_HELP: ReadonlyMap<string, PipelineHelp> = new Map([
  ['image-classification', {
    Icon: Tags,
    outcome: 'Assigns a label to the whole image.',
    example: { input: 'Status light photo', output: 'Green or amber' },
  }],
  ['object-detection', {
    Icon: ScanSearch,
    outcome: 'Finds objects and draws a box around each.',
    example: { input: 'Conveyor photo', output: 'Boxes around crates' },
  }],
  ['image-segmentation', {
    Icon: Layers3,
    outcome: 'Labels individual pixels to trace the shapes of objects or regions.',
    example: { input: 'Camera image', output: 'Floor and obstacles colored separately' },
  }],
  ['depth-estimation', {
    Icon: Mountain,
    outcome: 'Estimates which areas of a camera image are nearer or farther.',
    example: { input: 'Hallway photo', output: 'Map of near and far surfaces' },
  }],
  ['automatic-speech-recognition', {
    Icon: Captions,
    outcome: 'Transcribes speech into written text.',
    example: { input: 'Spoken command', output: '“Turn left” in writing' },
  }],
  ['audio-classification', {
    Icon: AudioLines,
    outcome: 'Assigns labels to sounds in an audio clip.',
    example: { input: 'Microphone clip', output: 'Buzzer or motor' },
  }],
  ['text-to-speech', {
    Icon: Volume2,
    outcome: 'Reads written words aloud.',
    example: { input: '“Battery low” in writing', output: 'Spoken warning' },
  }],
  ['robotics', {
    Icon: Bot,
    outcome: 'Uses robot observations or instructions to choose actions.',
    example: { input: 'Camera view and a target part', output: 'Gripper movements' },
  }],
  ['reinforcement-learning', {
    Icon: Repeat2,
    outcome: 'Chooses actions using a strategy learned by rewarding successful behavior.',
    example: { input: 'Joint and balance readings', output: 'Steps that keep the robot upright' },
  }],
  ['text-generation', {
    Icon: MessageSquareText,
    outcome: 'Writes a response from a text prompt.',
    example: { input: 'Written request', output: 'Step-by-step instructions' },
  }],
  ['image-text-to-text', {
    Icon: Speech,
    outcome: 'Answers in text using a picture and a written prompt.',
    example: { input: 'Sign photo and “What does it say?”', output: 'The words on the sign' },
  }],
]);

export function pipelineHelp(pipeline?: string): PipelineHelp | undefined {
  return pipeline === undefined ? undefined : PIPELINE_HELP.get(pipeline);
}
