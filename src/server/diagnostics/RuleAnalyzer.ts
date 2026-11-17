import { runChecks } from '@core/checks';
import type { Analyzer } from './Analyzer';

/** The design rules that need no kernel: supplies, grounds, net conflicts, mate fits, the PCB. */
export const ruleAnalyzer: Analyzer = { id: 'rules', label: 'Design rules', analyze: (project, lookup) => runChecks(project, lookup) };
