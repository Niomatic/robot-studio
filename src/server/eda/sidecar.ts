import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { CircuitElement } from '@core/boardCircuit';

/** A tscircuit element tree node; opaque to us. */
export type Element = unknown;

/** What Robot Studio uses of the EDA core (eda/index.mjs), typed as far as we rely on it. */
export interface EdaModules {
  createElement(type: string, props: Record<string, unknown> | null, children?: Element[]): Element;
  RootCircuit: new () => {
    add(element: Element): void;
    renderUntilSettled(): Promise<void>;
    getCircuitJson(): CircuitElement[];
    on(event: string, listener: (payload: { error?: { message?: string } }) => void): void;
  };
  runAllRoutingChecks(circuit: CircuitElement[]): Promise<CircuitElement[]>;
  checkEachPcbTraceNonOverlapping(circuit: CircuitElement[]): CircuitElement[];
  checkPadTraceClearance(circuit: CircuitElement[]): CircuitElement[];
  checkHoleTraceClearance(circuit: CircuitElement[]): CircuitElement[];
  checkViaTraceClearance(circuit: CircuitElement[]): CircuitElement[];
  checkViaPadClearance(circuit: CircuitElement[]): CircuitElement[];
  checkSameNetViaSpacing(circuit: CircuitElement[]): CircuitElement[];
  checkDifferentNetViaSpacing(circuit: CircuitElement[]): CircuitElement[];
  checkPcbTracesOutOfBoard(circuit: CircuitElement[]): CircuitElement[];
  checkCopperToBoardEdgeClearance(circuit: CircuitElement[]): CircuitElement[];
  checkSourceTracesMatchPcbTraceThickness(circuit: CircuitElement[]): CircuitElement[];
  convertCircuitJsonToGerberFiles(circuit: CircuitElement[]): Record<string, string>;
  CircuitJsonToKicadPcbConverter: new (circuit: CircuitElement[]) => { runUntilFinished(): void; getOutputString(): string };
}

let loading: Promise<EdaModules> | null = null;

/**
 * Loads the EDA core from its own folder (`eda/`, next to `src/`), where it is installed
 * with exactly pinned versions. It is imported by path so its packages resolve from that
 * folder and never from the app's own node_modules.
 */
export function loadEda(): Promise<EdaModules> {
  loading ??= (async () => {
    const roots = [process.cwd(), ...(typeof __dirname === 'string' ? [join(__dirname, '..', '..'), join(__dirname, '..', '..', '..')] : [])];
    const entry = roots.map((root) => join(root, 'eda', 'index.mjs')).find((file) => existsSync(join(file, '..', 'node_modules')));
    if (!entry) throw new Error('The EDA core is not installed. Run "npm install" in the project folder (it installs the eda/ folder too).');
    // Nothing in the EDA core may reach the network: its autorouter also has a cloud mode, which is never used.
    return (await import(/* @vite-ignore */ pathToFileURL(entry).href)) as EdaModules;
  })();
  loading.catch(() => (loading = null));
  return loading;
}
