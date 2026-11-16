import { expect, it } from 'vitest';
import { PnsProcess } from './PnsProcess';

const echo = `const rl=require('node:readline').createInterface({input:process.stdin});rl.on('line',s=>{const q=JSON.parse(s);process.stdout.write(JSON.stringify({id:q.id,ok:true,result:{op:q.method,value:q.params}})+'\\n')});`;

it('matches independent replies and closes all pending work when a session ends', async () => {
  const native = new PnsProcess(process.execPath, ['-e', echo]);
  try {
    const replies = await Promise.all([native.call('hello'), native.call('init', { net: 'N1', text: 'spaces;\n"$`' })]);
    expect(replies).toEqual([{ op: 'hello' }, { op: 'init', value: { net: 'N1', text: 'spaces;\n"$`' } }]);
    native.close();
    await expect(native.call('move')).rejects.toThrow(/ended/);
  } finally { native.close(); }
});

it('rejects malformed or unsolicited native messages rather than trusting a candidate', async () => {
  const native = new PnsProcess(process.execPath, ['-e', `process.stdin.once('data',()=>process.stdout.write('{"id":99,"ok":true}\\n'));`]);
  try { await expect(native.call('init')).rejects.toThrow(/Unexpected native router reply/); }
  finally { native.close(); }
});

it('bounds unanswered work and terminates a timed-out native process', async () => {
  const native = new PnsProcess(process.execPath, ['-e', 'process.stdin.resume();'], 200);
  try {
    const requests = [native.call('move'), native.call('move'), native.call('move'), native.call('move')];
    const settled = Promise.allSettled(requests);
    await expect(native.call('move')).rejects.toThrow(/busy/);
    expect((await settled).every((item) => item.status === 'rejected' && /in time/.test(String(item.reason)))).toBe(true);
    await expect(native.call('move')).rejects.toThrow(/ended/);
  } finally { native.close(); }
});
