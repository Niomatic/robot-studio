import { describe, expect, it } from 'vitest';
import { foundPrinters, mdnsQuery } from './discovery';

/** Finding printers on the local network: the question asked, and answers read — built here byte by byte, as a printer's would be. */

const name = (text: string): number[] => [...text.split('.').flatMap((label) => [label.length, ...new TextEncoder().encode(label)]), 0];
const u16 = (n: number): number[] => [n >> 8, n & 255];
const record = (owner: number[], type: number, data: number[]): number[] => [...owner, ...u16(type), ...u16(1), 0, 0, 0, 120, ...u16(data.length), ...data];
const message = (...answers: number[][]): Uint8Array => Uint8Array.from([0, 0, 0x84, 0, 0, 0, ...u16(answers.length), 0, 0, 0, 0, ...answers.flat()]);

describe('printers on the local network', () => {
  it('asks who offers a printer\'s web interface, for an answer to itself alone', () => {
    const query = mdnsQuery();
    expect([...query.subarray(0, 12)]).toEqual([0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0]);
    const text = new TextDecoder().decode(query);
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
});
