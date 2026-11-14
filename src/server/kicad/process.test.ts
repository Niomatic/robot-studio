import { describe, expect, it } from 'vitest';
import { processFailure, runKicad } from './process';

describe('KiCad child process', () => {
  it('passes spaces and shell metacharacters literally', async () => {
    const argument = 'a path with spaces & $(do-not-run) "quote"';
    const result = await runKicad(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', argument], { timeoutMs: 5000 });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(argument);
  });

  it('returns actionable start failures and bounds a stalled process', async () => {
    const missing = await runKicad('robot-studio-no-such-kicad-executable', [], { timeoutMs: 5000 });
    expect(missing.code).not.toBe(0);
    expect(missing.error).toBeTruthy();
    const timed = await runKicad(process.execPath, ['-e', 'setTimeout(()=>{}, 20000)'], { timeoutMs: 75 });
    expect(timed.timedOut).toBe(true);
    expect(processFailure(timed)).toContain('time limit');
  });

  it('cancels an active process and rejects starting after cancellation', async () => {
    const controller = new AbortController();
    const active = runKicad(process.execPath, ['-e', 'setTimeout(()=>{}, 20000)'], { timeoutMs: 5000, signal: controller.signal });
    controller.abort();
    expect((await active).cancelled).toBe(true);
    expect((await runKicad(process.execPath, [], { timeoutMs: 5000, signal: controller.signal })).cancelled).toBe(true);
  });
});
