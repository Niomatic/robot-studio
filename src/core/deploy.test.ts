import { describe, expect, it } from 'vitest';
import { checkDeployTarget, describeTarget, remoteDir, sshArgs, unpackCommand } from './deploy';

describe('where a Linux controller is deployed', () => {
  it('takes a host and a folder, and drops the usual port', () => {
    expect(checkDeployTarget({ host: ' pi@hexapod.local ', path: '~/hexapod/' })).toEqual({ host: 'pi@hexapod.local', path: '~/hexapod' });
    expect(checkDeployTarget({ host: '192.168.1.20', path: '/opt/robot', port: 2222 })).toEqual({ host: '192.168.1.20', path: '/opt/robot', port: 2222 });
    expect(checkDeployTarget({ host: 'pi@h', path: 'hexapod', port: 22 })).toEqual({ host: 'pi@h', path: 'hexapod' });
  });

  it('refuses anything that could reach the remote shell as a command', () => {
    for (const host of ['pi@h; rm -rf ~', '-oProxyCommand=x', 'pi@', '', 'a b']) expect(() => checkDeployTarget({ host, path: 'x' })).toThrow(/host/);
    for (const path of ['~/a b', '$(reboot)', '../etc', 'a/../b', "it's", '~/`x`', '']) expect(() => checkDeployTarget({ host: 'pi@h', path })).toThrow(/folder/);
    expect(() => checkDeployTarget({ host: 'pi@h', path: 'x', port: 70000 })).toThrow(/port/);
  });

  it('quotes the folder for the remote shell and never prompts for a password', () => {
    expect(remoteDir('~/hexapod')).toBe(`"$HOME"/'hexapod'`);
    expect(remoteDir('hexapod/code')).toBe(`"$HOME"/'hexapod/code'`);
    expect(remoteDir('/opt/robot')).toBe(`'/opt/robot'`);
    expect(unpackCommand('~/hexapod')).toBe(`mkdir -p "$HOME"/'hexapod' && tar -xf - -C "$HOME"/'hexapod'`);
    expect(sshArgs({ host: 'pi@h', path: 'x', port: 2222 })).toEqual(['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-p', '2222', 'pi@h']);
    expect(describeTarget({ host: 'pi@h', path: '~/hexapod' })).toBe('pi@h:~/hexapod');
  });
});
