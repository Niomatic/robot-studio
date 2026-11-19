import { madeBoards, type BuildPlan, type BuildStepId } from '@core/build';
import { PLATFORM_INFO } from '@core/extensions';
import { GROUP_INFO } from '@core/groups';
import { SHOP_INFO, SHOPS } from '@core/shops';

/** A place of a step's sheet, and the places inside it. */
export interface TreeNode {
  /** The block of the sheet it leads to. */
  block: string;
  label: string;
  count?: number;
  /** A step of the assembly to show in the step player. */
  assemblyStep?: number;
  children?: TreeNode[];
}

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);

/** The sections of a step's sheet as a tree (brief 214): groups, shops and their materials, boards and their controllers, steps and kits, apps by where they run. */
export function stepTree(step: BuildStepId, plan: BuildPlan): TreeNode[] {
  if (step === 'buy') {
    const groups = [...new Set(plan.buy.map((l) => l.group))];
    return [
      ...groups.map((g) => ({ block: `buy-${g}`, label: GROUP_INFO[g].label, count: sum(plan.buy.filter((l) => l.group === g), (l) => l.quantity) })),
      ...(plan.wires.length ? [{ block: 'buy-wires', label: 'Wires — cut list', count: sum(plan.wires, (w) => w.lengths_mm.length) }] : []),
    ];
  }
  if (step === 'make') {
    const shops = SHOPS.filter((s) => s !== 'pcb' && plan.make.some((g) => g.shop === s)).map((shop) => {
      const groups = plan.make.filter((g) => g.shop === shop);
      return {
        block: `make-${shop}`,
        label: SHOP_INFO[shop].label,
        count: sum(groups, (g) => g.pieces),
        children: groups.map((g) => ({ block: `make-${g.shop}-${g.material ?? ''}`, label: g.material ?? 'Material not said', count: g.pieces })),
      };
    });
    const boards = madeBoards(plan);
    return [
      ...shops,
      ...(boards.length ? [{ block: 'make-boards', label: 'Circuit boards', count: boards.length, children: boards.map((b) => ({ block: `make-board-${b.id}`, label: b.name, count: b.facts?.placed })) }] : []),
      ...(plan.bench.length ? [{ block: 'make-bench', label: 'After the machines', count: plan.bench.length }] : []),
    ];
  }
  if (step === 'program') {
    const controllers = (items: BuildPlan['controllers']) => items.map((c) => ({ block: `program-${c.partId}`, label: `${c.partId} · ${c.name}` }));
    return [
      ...plan.boards.filter((b) => b.controllers.length).map((b) => ({ block: `program-board-${b.id}`, label: b.name, count: b.controllers.length, children: controllers(b.controllers) })),
      ...(plan.controllers.length ? [{ block: 'program-bought', label: 'Bought boards', count: plan.controllers.length, children: controllers(plan.controllers) }] : []),
    ];
  }
  if (step === 'assemble') {
    const { steps, stages } = plan.assembly;
    return [
      ...(steps.length ? [{ block: 'assemble-steps', label: 'The steps', count: steps.length, children: steps.map((s, i) => ({ block: 'assemble-steps', label: `${i + 1}. ${s.title}`, assemblyStep: i })) }] : []),
      ...(stages.length ? [{ block: 'assemble-kits', label: 'The kits', count: stages.length, children: stages.map((s) => ({ block: `stage-${s.id}`, label: s.count > 1 ? `${s.title} × ${s.count}` : s.title, count: s.pieces * s.count || undefined })) }] : []),
    ];
  }
  return plan.apps.map((g) => ({ block: `apps-${g.platform}`, label: PLATFORM_INFO[g.platform].label, count: g.apps.length, children: g.apps.map((e) => ({ block: `tool-${e.id}`, label: e.title })) }));
}
