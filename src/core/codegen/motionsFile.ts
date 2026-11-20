import { joints as jointsOf, restValue } from '../joints';
import { motionDuration, valuesAt } from '../motion';
import type { Motion, Project } from '../types';
import { banner, cFloat, plain, pyFloat, quoted, uniqueIdents } from './emit';
import type { CodeLanguage } from './names';

/**
 * The robot's motions as source: for each one its keyframe times and, at each, the value of every joint of the
 * robot (in the order of the robot model) — a joint the motion does not move stays at rest. A program plays a
 * motion by going from row to row and interpolating between them.
 */

export interface MotionTable {
  ident: string;
  name: string;
  loop: boolean;
  duration: number;
  /** Seconds from the start, one per keyframe. */
  times: number[];
  /** One row per keyframe: every joint's value, in the order of the robot's joints. */
  rows: number[][];
}

export function motionTables(project: Project): MotionTable[] {
  const all = jointsOf(project);
  const usable = project.motions.filter((m) => m.keyframes.length > 0);
  const idents = uniqueIdents(usable.map((m) => m.name));
  return usable.map((motion: Motion, i) => ({
    ident: idents[i],
    name: motion.name,
    loop: motion.loop,
    duration: motionDuration(motion),
    times: motion.keyframes.map((k) => k.at),
    rows: motion.keyframes.map((k) => {
      const at = valuesAt(motion, k.at);
      return all.map((mate) => at[mate.id] ?? restValue(mate.joint));
    }),
  }));
}

const HOW = ['Times in seconds, values in degrees (mm for a joint that slides), one column per joint of the robot model.'];

function cFile(tables: MotionTable[], joints: number, controllerName: string, skipped: string[]): string {
  const lines = ['#pragma once', ...banner('c', 'Motions', controllerName, 'the motions', HOW), '#include <stdint.h>', '', `#define ROBOT_MOTION_COUNT ${tables.length}`, `#define ROBOT_MOTION_JOINTS ${joints}`, ''];
  for (const name of skipped) lines.push(`// "${plain(name)}" has no keyframes yet and is left out.`);
  if (!tables.length || !joints) {
    lines.push(!joints ? '// The robot has no joints yet, so there is nothing to tabulate.' : '// The robot has no motions yet: record one in Motion and its table appears here.', '');
    return lines.join('\n');
  }
  tables.forEach((t, i) => lines.push(`#define MOTION_${t.ident} ${i}`));
  lines.push('');
  for (const t of tables) {
    lines.push(`// ${plain(t.name)}: ${t.times.length} keyframe${t.times.length === 1 ? '' : 's'} over ${cFloat(t.duration, 3).slice(0, -1)} s${t.loop ? ', repeats' : ''}.`);
    lines.push(`static const float MOTION_${t.ident}_T[${t.times.length}] = {${t.times.map((v) => cFloat(v, 4)).join(', ')}};`);
    lines.push(`static const float MOTION_${t.ident}_Q[${t.times.length}][ROBOT_MOTION_JOINTS] = {`, ...t.rows.map((row) => `  {${row.map((v) => cFloat(v, 3)).join(', ')}},`), '};', '');
  }
  lines.push(
    'typedef struct {',
    '  const char *name;',
    '  uint16_t frames;    /* keyframes */',
    '  float duration;     /* seconds */',
    '  uint8_t loop;       /* 1 when it plays again from the start */',
    '  const float *t;     /* frames times */',
    '  const float *q;     /* frames rows of ROBOT_MOTION_JOINTS values: q[frame * ROBOT_MOTION_JOINTS + joint] */',
    '} RobotMotion;',
    '',
    'static const RobotMotion ROBOT_MOTIONS[ROBOT_MOTION_COUNT] = {',
    ...tables.map((t) => `  {${quoted(t.name)}, ${t.times.length}, ${cFloat(t.duration, 4)}, ${t.loop ? 1 : 0}, MOTION_${t.ident}_T, &MOTION_${t.ident}_Q[0][0]},`),
    '};',
    '',
  );
  return lines.join('\n');
}

function pyFile(tables: MotionTable[], controllerName: string, skipped: string[]): string {
  const lines = [...banner('python', 'Motions', controllerName, 'the motions', HOW)];
  for (const name of skipped) lines.push(`# "${plain(name)}" has no keyframes yet and is left out.`);
  lines.push('MOTIONS = {');
  for (const t of tables) {
    lines.push(`    ${quoted(t.name)}: {`, `        "loop": ${t.loop ? 'True' : 'False'},`, `        "duration": ${pyFloat(t.duration, 4)},`, `        "t": (${t.times.map((v) => pyFloat(v, 4)).join(', ')}${t.times.length === 1 ? ',' : ''}),`, '        "q": (');
    for (const row of t.rows) lines.push(`            (${row.map((v) => pyFloat(v, 3)).join(', ')}${row.length === 1 ? ',' : ''}),`);
    lines.push('        ),', '    },');
  }
  lines.push('}', '');
  return lines.join('\n');
}

export function motionsFile(project: Project, controllerName: string, language: CodeLanguage): string {
  const tables = motionTables(project);
  const skipped = project.motions.filter((m) => !m.keyframes.length).map((m) => m.name);
  return language === 'python' ? pyFile(tables, controllerName, skipped) : cFile(tables, jointsOf(project).length, controllerName, skipped);
}
