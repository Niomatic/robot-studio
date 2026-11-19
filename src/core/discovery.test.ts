import { describe, expect, it } from 'vitest';
import { bambuFound, foundPrinters, mdnsQuery } from './discovery';

/** Finding printers on the local network: the question asked, and answers read — built here byte by byte, as a printer's would be. */

const name = (text: string): number[] => [...text.split('.').flatMap((label) => [label.length, ...new TextEncoder().encode(label)]), 0];
const u16 = (n: number): number[] => [n >> 8, n & 255];
const record = (owner: number[], type: number, data: number[]): number[] => [...owner, ...u16(type), ...u16(1), 0, 0, 0, 120, ...u16(data.length), ...data];
const message = (...answers: number[][]): Uint8Array => Uint8Array.from([0, 0, 0x84, 0, 0, 0, ...u16(answers.length), 0, 0, 0, 0, ...answers.flat()]);

describe('printers on the local network', () => {
  it('asks who offers a printer\'s web interface, for an answer to itself alone', () => {
    const query = mdnsQuery();
    expect([...query.subarray(0, 12)]).toEqual([0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0]);
    const text = new TextDecoder().decode(query);
    expect(text).toContain('_prusalink');
    expect(text).toContain('_octoprint');
    expect(text).toContain('_moonraker');
    // Each question asks for a pointer, with the bit that asks for a direct answer.
    expect([...query.subarray(query.length - 4)]).toEqual([0, 12, 0x80, 1]);
  });

  it('reads who answered: the kind of interface, its name, and where it is', () => {
    const service = '_moonraker._tcp.local';
    const instance = `Voron 2.4.${service}`;
    const answer = message(
      record(name(service), 12, name(instance)),
      // Served by the host voron.local on port 7125, which is at 192.168.1.42.
      record(name(instance), 33, [0, 0, 0, 0, ...u16(7125), ...name('voron.local')]),
      record(name('voron.local'), 1, [192, 168, 1, 42]),
      record(name(instance), 16, [...[13, ...new TextEncoder().encode('version=0.9.3')], ...[5, ...new TextEncoder().encode('x=abc')]]),
    );
    expect(foundPrinters([answer])).toEqual([{ kind: 'moonraker', name: 'Voron 2.4', address: 'http://192.168.1.42:7125', says: 'version=0.9.3' }]);
  });

  it('follows the pointers DNS shortens names with, and puts together what came in several answers', () => {
    // The service name once, at offset 12 of the message; the instance and its records point back at it.
    const service = name('_octoprint._tcp.local');
    const pointer = [0xc0, 12];
    const instance = [6, ...new TextEncoder().encode('OctoPi'), ...pointer];
    const first = Uint8Array.from([0, 0, 0x84, 0, 0, 0, 0, 1, 0, 0, 0, 0, ...service, ...u16(12), ...u16(1), 0, 0, 0, 120, ...u16(instance.length), ...instance]);
    const second = message(record(name('OctoPi._octoprint._tcp.local'), 33, [0, 0, 0, 0, ...u16(80), ...name('octopi.local')]));
    // No address was said: the host's own name is where it answers. Port 80 is not written.
    expect(foundPrinters([first, second])).toEqual([{ kind: 'octoprint', name: 'OctoPi', address: 'http://octopi.local' }]);
    // An instance nobody says where to find is no printer to link; a message cut short is read as far as it goes.
    expect(foundPrinters([first])).toEqual([]);
    expect(foundPrinters([second.subarray(0, 30), new Uint8Array(5)])).toEqual([]);
  });

  it('finds PrusaLink as Prusa\'s own firmware announces it, and counts a printer once that also answers as OctoPrint', () => {
    // A printer's own firmware: the service, on port 80, under its host name, and nothing more said.
    const own = '_prusalink._tcp.local';
    const mk4 = message(
      record(name(own), 12, name(`prusa-mk4.${own}`)),
      record(name(`prusa-mk4.${own}`), 33, [0, 0, 0, 0, ...u16(80), ...name('prusa-mk4.local')]),
      record(name('prusa-mk4.local'), 1, [192, 168, 1, 50]),
    );
    expect(foundPrinters([mk4])).toEqual([{ kind: 'prusalink', name: 'prusa-mk4', address: 'http://192.168.1.50' }]);
    // PrusaLink on a Raspberry Pi answers under both names, at one address: it is one printer, with PrusaLink.
    const legacy = '_octoprint._tcp.local';
    const pi = message(
      record(name(own), 12, name(`PrusaLink at mk3.${own}`)),
      record(name(`PrusaLink at mk3.${own}`), 33, [0, 0, 0, 0, ...u16(8080), ...name('mk3.local')]),
      record(name(legacy), 12, name(`PrusaLink at mk3.${legacy}`)),
      record(name(`PrusaLink at mk3.${legacy}`), 33, [0, 0, 0, 0, ...u16(8080), ...name('mk3.local')]),
      record(name('mk3.local'), 1, [192, 168, 1, 51]),
    );
    expect(foundPrinters([pi])).toEqual([{ kind: 'prusalink', name: 'PrusaLink at mk3', address: 'http://192.168.1.51:8080' }]);
  });

  it('reads the notice a Bambu Lab printer sends of itself: its name, its address and its serial number', () => {
    const notice = ['NOTIFY * HTTP/1.1', 'HOST: 239.255.255.250:1900', 'Server: UPnP/1.0', 'Location: 192.168.1.60', 'NT: urn:bambulab-com:device:3dprinter:1', 'USN: 01S00C123456789', 'Cache-Control: max-age=1800', 'DevModel.bambu.com: C12', 'DevName.bambu.com: Workshop P1S', 'DevConnect.bambu.com: lan', 'DevBind.bambu.com: free', ''].join('\r\n');
    expect(bambuFound(notice)).toEqual({ kind: 'bambu', name: 'Workshop P1S', address: '192.168.1.60', serial: '01S00C123456789', says: 'model=P1S, mode=lan' });
    // The X1 Carbon names itself in words.
    expect(bambuFound(notice.replace('DevModel.bambu.com: C12', 'DevModel.bambu.com: 3DPrinter-X1-Carbon').replace('DevConnect.bambu.com: lan', 'DevConnect.bambu.com: cloud'))).toMatchObject({ says: 'model=X1 Carbon, mode=cloud' });
    // A model whose code is not known is said by its code; a notice of anything else is nobody's.
    expect(bambuFound(notice.replace('DevModel.bambu.com: C12', 'DevModel.bambu.com: Z9').replace('DevName.bambu.com: Workshop P1S', 'DevName.bambu.com:'))).toMatchObject({ name: 'Z9', says: 'model=Z9, mode=lan' });
    expect(bambuFound('NOTIFY * HTTP/1.1\r\nNT: upnp:rootdevice\r\nLocation: http://192.168.1.1:80/x.xml\r\nUSN: uuid:1\r\n')).toBeUndefined();
    expect(bambuFound('NOTIFY * HTTP/1.1\r\nNT: urn:bambulab-com:device:3dprinter:1\r\n')).toBeUndefined();
  });
});
