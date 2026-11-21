import { useCallback, useEffect, useMemo, useState } from 'react';
import { BUILD_STEPS, buildPlan, stepStatus, type BuildExport, type BuildState, type BuildStepId, type ShoppingListExport, type StepStatus } from '@core/build';
import { client } from '@/state/api';
import { request, useApp, useIssues, useLookup } from '@/state/store';
import { useWorkshop } from './workshop/useWorkshop';

/** The build plan of the robot as it is now, and where each step stands. Recomputed when the design changes. */
export function useBuildPlan() {
  const project = useApp((s) => s.project)!;
  const firmware = useApp((s) => s.firmware);
  const issues = useIssues();
  const lookup = useLookup();
  // This computer's machines: the made parts are held to the one each comes off.
  const workshop = useWorkshop();
  const plan = useMemo(() => buildPlan(project, lookup), [project, lookup]);
  const status = useMemo(() => Object.fromEntries(BUILD_STEPS.map((s) => [s, stepStatus(s, plan, issues, firmware, workshop)])) as Record<BuildStepId, StepStatus>, [plan, issues, firmware, workshop]);
  return { plan, status };
}

export interface BuildFolder {
  state: BuildState | null;
  /** The steps being written right now. */
  busy: BuildStepId[] | null;
  write(steps: BuildStepId[]): Promise<void>;
  saveShoppingList(chooseLocation: boolean): Promise<ShoppingListExport | null>;
  choose(): Promise<void>;
  reveal(): void;
}

/** Where the build is written, writing it, and what the last export wrote. */
export function useBuildFolder(): BuildFolder {
  const robot = useApp((s) => s.project!.name);
  const projectId = useApp((s) => s.project!.id);
  const toast = useApp((s) => s.toast);
  const [state, setState] = useState<BuildState | null>(null);
  const [busy, setBusy] = useState<BuildStepId[] | null>(null);
  const refresh = useCallback(async () => setState(await request<BuildState>('build.state')), []);

  // The folder is named after the robot: ask again when the robot is renamed.
  useEffect(() => {
    void refresh();
  }, [refresh, robot, projectId]);

  const write = async (steps: BuildStepId[]) => {
    setBusy(steps);
    const done = await request<BuildExport>('build.export', { steps });
    setBusy(null);
    if (!done) return;
    const notes = done.warnings.length ? ` ${done.warnings.length} note${done.warnings.length > 1 ? 's' : ''}: ${done.warnings[0]}` : '';
    toast(done.warnings.length ? 'error' : 'info', `Wrote ${done.files.length} files in ${(done.ms / 1000).toFixed(1)} s to ${done.folder}.${notes}`);
    await refresh();
  };

  const choose = async () => {
    const r = await request<BuildState | { cancelled: true }>('build.choose');
    if (r && 'folder' in r) setState(r);
  };

  const saveShoppingList = async (chooseLocation: boolean) => {
    setBusy(['buy']);
    try {
      const result = await client.call<ShoppingListExport | { cancelled: true }>('build.exportShoppingList', { chooseLocation, projectId });
      if ('cancelled' in result) return null;
      await refresh();
      return result;
    } finally {
      setBusy(null);
    }
  };

  return { state, busy, write, saveShoppingList, choose, reveal: () => void request('build.reveal') };
}

/** Prints a page of HTML through the window's own print dialog (which can also save it as a PDF). */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0';
  frame.srcdoc = html;
  frame.onload = () => {
    const page = frame.contentWindow;
    if (!page) return frame.remove();
    page.addEventListener('afterprint', () => frame.remove());
    page.print();
  };
  document.body.appendChild(frame);
}
