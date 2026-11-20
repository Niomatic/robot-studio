import type { ModuleDef } from '../types';

/**
 * The files Robot Studio writes for a controller from the design (package C4 of docs/robot-building-plan.md):
 * their names and what each is. Names only — no generator is imported here, so the command layer can
 * refuse a write to one of them without pulling the generators in.
 */

export type CodeLanguage = 'c' | 'python';

/** A Linux computer is programmed in Python; a microcontroller in C++ (an Arduino sketch). */
export const languageOf = (def: ModuleDef): CodeLanguage => (def.programmable?.platform === 'linux' ? 'python' : 'c');

export type GeneratedId = 'pins' | 'robot' | 'motions' | 'ai';

export interface GeneratedKind {
  id: GeneratedId;
  file: Record<CodeLanguage, string>;
  title: string;
  /** What the file holds, in a line. */
  what: string;
  /** What it is generated from: where a person changes it. */
  follows: string;
  /** The same in two words, for a label beside the file's name. */
  from: string;
}

export const GENERATED: readonly GeneratedKind[] = [
  { id: 'pins', file: { c: 'pins.h', python: 'pins.py' }, title: 'Pin map', what: 'One constant for every wired pin of this board', follows: 'the schematic', from: 'the schematic' },
  {
    id: 'robot',
    file: { c: 'robot_model.h', python: 'robot_model.py' },
    title: 'Robot model',
    what: 'Every joint with its travel, its place in the robot and how this board commands it; the devices on its buses; the limbs with their lengths',
    follows: 'the robot and its wiring',
    from: 'the design',
  },
  { id: 'motions', file: { c: 'robot_motions.h', python: 'robot_motions.py' }, title: 'Motions', what: 'Every motion as a table of joint values over time, in the order of the robot model', follows: 'the motions', from: 'the motions' },
  { id: 'ai', file: { c: 'robot_ai.h', python: 'robot_ai.py' }, title: 'AI models', what: 'The AI models that run on this board: where each one\'s file is beside the code, what it reads and what it gives', follows: 'the AI place', from: 'the AI place' },
];

export interface GeneratedName {
  id: GeneratedId;
  path: string;
  title: string;
  what: string;
  follows: string;
  from: string;
}

/** The generated files of a controller, by the names they have in its language. */
export const generatedNames = (def: ModuleDef): GeneratedName[] => GENERATED.map((k) => ({ id: k.id, path: k.file[languageOf(def)], title: k.title, what: k.what, follows: k.follows, from: k.from }));

/** The generated file a path names on this controller, if it names one. */
export const generatedKind = (def: ModuleDef, path: string): GeneratedName | undefined => generatedNames(def).find((k) => k.path === path);
