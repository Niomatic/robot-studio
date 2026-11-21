import { purchaseEstimate, purchaseUrl, type PartPurchase, type PurchaseEstimate } from '../purchases';
import type { ModuleLookup, Project } from '../types';

export interface PurchaseCommand {
  type: 'purchase.set';
  moduleId: string;
  url?: string | null;
  estimate?: PurchaseEstimate | null;
}

export function setPurchaseDetails(project: Project, command: PurchaseCommand, lookup: ModuleLookup) {
  const { moduleId, url, estimate } = command;
  if (url === undefined && estimate === undefined) throw new Error('Say which purchase details to set or clear.');
  const part = lookup(moduleId);
  if (!part || part.manufacturing || part.boardLand) throw new Error(`"${moduleId}" must name a part that can be bought.`);

  const previous = project.purchases ?? [];
  const entry: PartPurchase = { ...previous.find((item) => item.moduleId === moduleId), moduleId };
  if (url === null) delete entry.url;
  else if (url !== undefined) entry.url = purchaseUrl(url);
  if (estimate === null) delete entry.estimate;
  else if (estimate !== undefined) entry.estimate = purchaseEstimate(estimate);

  const kept = previous.filter((item) => item.moduleId !== moduleId);
  const details = entry.url || entry.estimate ? entry : null;
  if (details) kept.push(details);
  if (kept.length) project.purchases = kept;
  else delete project.purchases;
  return { moduleId, purchase: details };
}
