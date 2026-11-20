import type { ComputeRule } from '../computeBudget';
import { computeCameras } from './cameras';
import { computeCan } from './can';
import { computeNeeds } from './needs';
import { computePower } from './power';
import { computeSupplyRange } from './supplyRange';

/**
 * Every rule of a computer's budget (brief 217, L1), in the order their findings are listed. A new rule is a module here that
 * implements `ComputeRule`, and one line in this list — the design checks, check_compute_budget and the window read the interface.
 */
export const COMPUTE_RULES: readonly ComputeRule[] = [computeSupplyRange, computePower, computeCameras, computeCan, computeNeeds];
