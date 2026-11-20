import { AI_FORMAT_INFO, deployedPath, modelsOn } from '../ai/models';
import type { AiModel, TensorSpec } from '../ai/types';
import type { Project } from '../types';
import { banner, plain, quoted, uniqueIdents } from './emit';
import type { CodeLanguage } from './names';

/**
 * The AI models that run on a controller, as source (brief 220). A model is made and managed in the AI place; a
 * program only uses it: it loads the file named here with the runtime of its choice and feeds it tensors of these
 * shapes. Run and Deploy put each model's files beside the code, under models/<id>/.
 */

const HOW = [
  'The models are made and managed in the AI place; code only uses them.',
  'Each model\'s files are copied beside this code, under models/<id>/, when it is run or deployed.',
  'A dimension that is not fixed (a batch, a sequence) is None in Python and -1 in C.',
];

const fixed = (t: TensorSpec): number | null => (t.shape.every((d) => typeof d === 'number') ? (t.shape as number[]).reduce((n, d) => n * d, 1) : null);
const shapeText = (t: TensorSpec): string => `${plain(t.name)} · ${t.dtype} [${t.shape.join(', ')}]`;

function pyTensors(list: TensorSpec[] | undefined): string {
  if (!list?.length) return '()';
  const dims = (t: TensorSpec) => `(${t.shape.map((d) => (typeof d === 'number' ? d : 'None')).join(', ')}${t.shape.length === 1 ? ',' : ''})`;
  return `(${list.map((t) => `(${quoted(t.name)}, ${quoted(t.dtype)}, ${dims(t)})`).join(', ')},)`;
}

function pyFile(models: AiModel[], controllerName: string): string {
  const lines = [...banner('python', 'AI models', controllerName, 'the AI place', HOW)];
  if (!models.length) lines.push('# No model runs on this board yet: put one on it in the AI place.');
  lines.push('MODELS = {');
  for (const m of models) {
    lines.push(
      `    ${quoted(m.id)}: {`,
      `        "name": ${quoted(m.name)},`,
      `        "task": ${quoted(m.task)},`,
      `        "format": ${quoted(m.format)},`,
      `        "file": ${quoted(deployedPath(m.id, m.main))},`,
      `        "files": (${m.files.map((f) => quoted(deployedPath(m.id, f.path))).join(', ')},),`,
      `        "inputs": ${pyTensors(m.inputs)},`,
      `        "outputs": ${pyTensors(m.outputs)},`,
      '    },',
    );
  }
  lines.push('}', '');
  return lines.join('\n');
}

function cFile(models: AiModel[], controllerName: string): string {
  const lines = ['#pragma once', ...banner('c', 'AI models', controllerName, 'the AI place', HOW), '#include <stdint.h>', '', `#define ROBOT_AI_MODEL_COUNT ${models.length}`];
  if (!models.length) {
    lines.push('// No model runs on this board yet: put one on it in the AI place.', '');
    return lines.join('\n');
  }
  const idents = uniqueIdents(models.map((m) => m.id));
  models.forEach((_, i) => lines.push(`#define MODEL_${idents[i]} ${i}`));
  lines.push('');
  models.forEach((m, i) => {
    const id = `MODEL_${idents[i]}`;
    lines.push(`// ${plain(m.name)}: ${AI_FORMAT_INFO[m.format].label}.`, `#define ${id}_FILE ${quoted(deployedPath(m.id, m.main))}`);
    for (const [side, list] of [['IN', m.inputs ?? []], ['OUT', m.outputs ?? []]] as const) {
      const names = uniqueIdents(list.map((t) => t.name));
      list.forEach((t, k) => {
        const size = fixed(t);
        lines.push(`// ${side === 'IN' ? 'reads' : 'gives'} ${shapeText(t)}`);
        if (size !== null) lines.push(`#define ${id}_${side}_${names[k]}_SIZE ${size}`);
        if (t.shape.length) lines.push(`static const int32_t ${id}_${side}_${names[k]}_SHAPE[${t.shape.length}] = {${t.shape.map((d) => (typeof d === 'number' ? d : -1)).join(', ')}};`);
      });
    }
    lines.push('');
  });
  lines.push(
    'typedef struct {',
    '  const char *id;',
    '  const char *name;',
    '  const char *format;',
    '  const char *file;   /* beside this code */',
    '  uint8_t inputs;',
    '  uint8_t outputs;',
    '} RobotAiModel;',
    '',
    'static const RobotAiModel ROBOT_AI_MODELS[ROBOT_AI_MODEL_COUNT] = {',
    ...models.map((m, i) => `  {${quoted(m.id)}, ${quoted(m.name)}, ${quoted(m.format)}, MODEL_${idents[i]}_FILE, ${m.inputs?.length ?? 0}, ${m.outputs?.length ?? 0}},`),
    '};',
    '',
  );
  return lines.join('\n');
}

export function aiFile(project: Project, partId: string, controllerName: string, language: CodeLanguage): string {
  const models = modelsOn(project, partId);
  return language === 'python' ? pyFile(models, controllerName) : cFile(models, controllerName);
}
