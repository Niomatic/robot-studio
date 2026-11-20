import type { Issue, Project } from '../types';
import { projectModels } from './models';

/**
 * What is wrong with a model as the project holds it. Whether it fits the computer it runs on is the compute
 * budget's to say (core/computeBudget.ts takes every model's need); this is what a model lacks by itself.
 */
export function aiModelIssues(project: Project): Issue[] {
  const issues: Issue[] = [];
  for (const model of projectModels(project)) {
    if (model.missing?.length) {
      issues.push({
        severity: 'warning',
        code: 'ai.missing_weights',
        message: `${model.name} keeps its weights in ${model.missing.join(', ')}, which ${model.missing.length === 1 ? 'is' : 'are'} not among its files: it cannot be loaded until ${model.missing.length === 1 ? 'that file is' : 'those files are'} added to it (AI place → the model → Files).`,
        ...(model.runsOn ? { parts: [model.runsOn] } : {}),
      });
    }
  }
  return issues;
}
