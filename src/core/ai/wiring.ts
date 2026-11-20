/**
 * A policy's wiring (package AI3): what each of its inputs is — the body's velocity, the joints' positions, the
 * commanded velocity, its own last action — what each output is, in which order the joints stand, and how often it
 * is called. A policy's file alone does not say this: the tool that exported it writes it beside the file, and
 * Robot Studio reads it from there, never types it. Pure.
 *
 * Read today: the YAML that NVIDIA's LEAPP writes beside an exported policy (Isaac Lab's `leapp export`).
 */
import { joints } from '../joints';
import { safeName } from '../robotModel/build';
import type { Project } from '../types';
import type { AiModel } from './types';
import { parseYamlLite } from './yamlLite';

/** What an input of a policy is. */
export type WiringInputRole = 'base_linear_velocity' | 'base_angular_velocity' | 'base_rotation' | 'command_velocity' | 'joint_position' | 'joint_velocity' | 'feedback' | 'unknown';
/** What an output of a policy is. */
export type WiringOutputRole = 'joint_position_target' | 'stiffness' | 'damping' | 'feedback' | 'unknown';

export interface WiredTensor<Role> {
  /** The tensor's name in the model's file. */
  name: string;
  role: Role;
  /** What each of its numbers is, in order: joint names, or x, y, z … */
  elements?: string[];
  /** As its exporter calls it ("state/joint/position"), kept for a role Robot Studio does not know. */
  kind?: string;
}

export interface PolicyWiring {
  /** The format the wiring was read from. */
  source: 'leapp';
  /** What wrote it: "LEAPP 0.7.2". */
  writer?: string;
  /** The file of the model it was read from. */
  file: string;
  /** How often the policy is called, per second. */
  rate_Hz: number;
  inputs: WiredTensor<WiringInputRole>[];
  outputs: WiredTensor<WiringOutputRole>[];
  /** An output fed back into an input at the next call: the policy's own last action. */
  feedback: { from: string; to: string }[];
  /** The file of the model that holds what a fed-back input starts from. */
  initial?: string;
  /** The checksum the wiring states for the model's file. */
  sha256?: string;
}

export const INPUT_ROLE_INFO: Record<WiringInputRole, string> = {
  base_linear_velocity: "the body's velocity, in its own frame",
  base_angular_velocity: "the body's turn rate, in its own frame",
  base_rotation: "the body's orientation",
  command_velocity: 'the velocity it is told to walk at',
  joint_position: "the joints' positions",
  joint_velocity: "the joints' speeds",
  feedback: 'its own last action',
  unknown: 'something Robot Studio does not know',
};
export const OUTPUT_ROLE_INFO: Record<WiringOutputRole, string> = {
  joint_position_target: 'where every joint should go',
  stiffness: 'the stiffness of every joint drive',
  damping: 'the damping of every joint drive',
  feedback: 'its action, fed back at the next call',
  unknown: 'something Robot Studio does not know',
};

const INPUT_KINDS: Record<string, WiringInputRole> = {
  'state/body/linear_velocity': 'base_linear_velocity',
  'state/body/angular_velocity': 'base_angular_velocity',
  'state/body/rotation': 'base_rotation',
  'command/body/velocity': 'command_velocity',
  'state/joint/position': 'joint_position',
  'state/joint/velocity': 'joint_velocity',
};
const OUTPUT_KINDS: Record<string, WiringOutputRole> = { 'target/joint/position': 'joint_position_target', kp: 'stiffness', kd: 'damping' };

type Dict = Record<string, unknown>;
const dict = (value: unknown): Dict => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Dict) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** "model/tensor" → "tensor". */
const leaf = (path: unknown): string => String(path).split('/').pop() ?? '';

/** The names of a tensor's numbers: LEAPP writes them a row for each dimension but the last. */
function elementsOf(value: unknown): string[] | undefined {
  let names = list(value);
  while (names.length === 1 && Array.isArray(names[0])) names = names[0] as unknown[];
  return names.length && names.every((n) => typeof n === 'string' || typeof n === 'number') ? names.map(String) : undefined;
}

/**
 * The wiring LEAPP wrote for the model whose file is `modelFile`, from the text of its YAML. Throws, in words, when
 * the text is not such a description or does not describe that file.
 */
export function wiringFromLeapp(text: string, file: string, modelFile: string): PolicyWiring {
  const doc = dict(parseYamlLite(text));
  const models = dict(doc.models);
  const pipeline = dict(doc.pipeline);
  const names = Object.keys(models);
  if (!names.length || !Object.keys(pipeline).length) throw new Error(`${file} is not a policy description as LEAPP writes it (it has no "models" and "pipeline").`);
  const base = modelFile.split('/').pop();
  const name = names.find((n) => String(dict(dict(models[n]).parameters).model_path ?? '').split(/[\\/]/).pop() === base);
  if (!name) throw new Error(`${file} describes ${names.join(', ')}, none of which is ${base}.`);
  if (names.length > 1) throw new Error(`${file} wires ${names.length} models together: Robot Studio plays a policy that is one model.`);
  const model = dict(models[name]);
  const rate = Number(dict(pipeline.configs).frequency);
  if (!(rate > 0 && rate <= 10_000)) throw new Error(`${file} does not say how often the policy is called (pipeline.configs.frequency).`);

  const feedback = Object.entries(dict(pipeline.feedback_flow)).flatMap(([from, to]) => list(to).map((target) => ({ from: leaf(from), to: leaf(target) })));
  const tensor = <Role>(raw: unknown, kinds: Record<string, Role>, fed: Set<string>, loop: Role, unknown: Role): WiredTensor<Role> => {
    const t = dict(raw);
    const kind = typeof t.kind === 'string' ? t.kind : undefined;
    const tensorName = String(t.name ?? '');
    const elements = elementsOf(t.element_names);
    const role = kind && kinds[kind] ? kinds[kind]! : fed.has(tensorName) ? loop : unknown;
    return { name: tensorName, role, ...(elements ? { elements } : {}), ...(kind && !kinds[kind] ? { kind } : {}) };
  };
  const inputs = list(model.inputs).map((t) => tensor<WiringInputRole>(t, INPUT_KINDS, new Set(feedback.map((f) => f.to)), 'feedback', 'unknown'));
  const outputs = list(model.outputs).map((t) => tensor<WiringOutputRole>(t, OUTPUT_KINDS, new Set(feedback.map((f) => f.from)), 'feedback', 'unknown'));
  if (!inputs.length || !outputs.length || [...inputs, ...outputs].some((t) => !t.name)) throw new Error(`${file} does not list the model's inputs and outputs.`);

  const system = dict(doc['system information']);
  const sha = dict(model.parameters).sha256sum;
  return normalizeWiring({
    source: 'leapp',
    ...(system['leapp version'] !== undefined ? { writer: `LEAPP ${String(system['leapp version'])}` } : {}),
    file,
    rate_Hz: rate,
    inputs,
    outputs,
    feedback,
    ...(typeof pipeline.initial_values === 'string' ? { initial: pipeline.initial_values } : {}),
    ...(typeof sha === 'string' ? { sha256: sha.toLowerCase() } : {}),
  })!;
}

const INPUT_ROLES = Object.keys(INPUT_ROLE_INFO);
const OUTPUT_ROLES = Object.keys(OUTPUT_ROLE_INFO);

/** A wiring kept with a model; one that cannot be read is no wiring (never a reason to lose the model). */
export function normalizeWiring(raw: unknown): PolicyWiring | undefined {
  const w = dict(raw);
  if (w.source !== 'leapp' || typeof w.file !== 'string' || typeof w.rate_Hz !== 'number' || !(w.rate_Hz > 0)) return undefined;
  const tensors = <Role extends string>(value: unknown, roles: string[]): WiredTensor<Role>[] | undefined => {
    const all = list(value).slice(0, 64);
    const out: WiredTensor<Role>[] = [];
    for (const item of all) {
      const t = dict(item);
      if (typeof t.name !== 'string' || !t.name || t.name.length > 200 || !roles.includes(String(t.role))) return undefined;
      const elements = Array.isArray(t.elements) && t.elements.length <= 4096 && t.elements.every((e) => typeof e === 'string' && e.length <= 200) ? (t.elements as string[]) : undefined;
      out.push({ name: t.name, role: t.role as Role, ...(elements ? { elements } : {}), ...(typeof t.kind === 'string' ? { kind: t.kind.slice(0, 120) } : {}) });
    }
    return out.length ? out : undefined;
  };
  const inputs = tensors<WiringInputRole>(w.inputs, INPUT_ROLES);
  const outputs = tensors<WiringOutputRole>(w.outputs, OUTPUT_ROLES);
  if (!inputs || !outputs) return undefined;
  const feedback = list(w.feedback)
    .map(dict)
    .filter((f) => typeof f.from === 'string' && typeof f.to === 'string')
    .map((f) => ({ from: String(f.from), to: String(f.to) }));
  return {
    source: 'leapp',
    ...(typeof w.writer === 'string' ? { writer: w.writer.slice(0, 80) } : {}),
    file: w.file.slice(0, 300),
    rate_Hz: w.rate_Hz,
    inputs,
    outputs,
    feedback,
    ...(typeof w.initial === 'string' ? { initial: w.initial.slice(0, 300) } : {}),
    ...(typeof w.sha256 === 'string' && /^[0-9a-f]{64}$/.test(w.sha256) ? { sha256: w.sha256 } : {}),
  };
}

/** A joint's name as an exporter may have written it: letters and digits, everything else one underscore. */
export const jointKey = (name: string): string => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** The joint names a wiring uses, each once, in the order they first appear. */
export function wiredJoints(wiring: PolicyWiring): string[] {
  const roles = new Set<string>(['joint_position', 'joint_velocity', 'joint_position_target']);
  return [...new Set([...wiring.inputs, ...wiring.outputs].filter((t) => roles.has(t.role)).flatMap((t) => t.elements ?? []))];
}

/** Which joint of the robot each joint name of the wiring is — by its name, however it was spelled, by its name in the robot description, or by its id — and which are no joint of it. */
export function matchJoints(project: Project, names: string[]): { joints: Record<string, string>; missing: string[] } {
  const all = joints(project);
  const byKey = new Map(all.map((m) => [jointKey(m.joint.name), m.id]));
  // A policy trained on the robot description the studio writes names a joint as that file does: its model name (core/robotModel).
  for (const m of all) if (!byKey.has(jointKey(safeName(`${m.id}_${m.joint.name}`)))) byKey.set(jointKey(safeName(`${m.id}_${m.joint.name}`)), m.id);
  const ids = new Set(all.map((m) => m.id));
  const found: Record<string, string> = {};
  const missing: string[] = [];
  for (const name of names) {
    const id = ids.has(name) ? name : byKey.get(jointKey(name));
    if (id) found[name] = id;
    else missing.push(name);
  }
  return { joints: found, missing };
}

/** A wiring in a sentence: how often it is called, what it reads and what it gives. */
export function wiringText(wiring: PolicyWiring): string {
  const count = (elements?: string[]) => (elements?.length ? `${elements.length} ` : '');
  const reads = wiring.inputs.map((t) => (t.role === 'joint_position' || t.role === 'joint_velocity' ? `${count(t.elements)}${INPUT_ROLE_INFO[t.role].replace('the ', '')}` : INPUT_ROLE_INFO[t.role]));
  const gives = wiring.outputs.filter((t) => t.role !== 'feedback').map((t) => (t.role === 'joint_position_target' ? `where ${t.elements?.length ?? 'its'} joints should go` : OUTPUT_ROLE_INFO[t.role]));
  return `Called ${Number(wiring.rate_Hz.toFixed(2))} times a second. It reads ${reads.join(', ')}; it gives ${gives.join(', ')}.`;
}

/** The models of a project that can drive this robot: their wiring was read, and every joint it moves is a joint of the robot. */
export function policiesFor(project: Project): AiModel[] {
  return (project.aiModels ?? []).filter((model) => {
    const names = model.wiring ? wiredJoints(model.wiring) : [];
    return names.length > 0 && matchJoints(project, names).missing.length === 0;
  });
}
