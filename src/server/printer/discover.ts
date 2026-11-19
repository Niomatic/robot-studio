import { createSocket, type Socket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { foundPrinters, mdnsQuery, type FoundPrinter } from '@core/discovery';
import { isLocalHost } from '@core/printerLink';

const MDNS_GROUP = '224.0.0.251';
const MDNS_PORT = 5353;

const shut = (socket: Socket) => {
  try {
    socket.close();
  } catch {
    /* closed already */
  }
};

/** Whether what was found is on the local network: its address a web address there, or a bare host. */
const local = (printer: FoundPrinter): boolean => {
  try {
    return isLocalHost(/^https?:\/\//i.test(printer.address) ? new URL(printer.address).hostname : printer.address);
  } catch {
    return false;
  }
};

/**
 * Looks for the printers of the local network by themselves, for a few seconds, on every network this computer
 * is on: asks by multicast DNS who offers a printer's web interface (PrusaLink, OctoPrint and Moonraker announce
 * themselves so), and asks each installed add-on that finds its maker's printers its own way (`more`). Nothing
 * but the one question leaves the computer, and it goes no further than the local network. Never rejects: a
 * network that cannot be asked gives no printers.
 */
export function discoverPrinters(waitMs = 8000, more: ((waitMs: number) => Promise<FoundPrinter[]>)[] = []): Promise<FoundPrinter[]> {
  const asked = new Promise<FoundPrinter[]>((resolve) => {
    const answers: Uint8Array[] = [];
    const own = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address));
    const asking = createSocket({ type: 'udp4', reuseAddr: true });
    asking.on('message', (msg) => answers.push(new Uint8Array(msg)));
    asking.on('error', () => undefined);
    asking.bind(0, () => {
      for (const address of own) {
        try {
          asking.setMulticastInterface(address);
          asking.send(mdnsQuery(), MDNS_PORT, MDNS_GROUP);
        } catch {
          /* a network that cannot be asked is left out */
        }
      }
    });
    setTimeout(() => {
      shut(asking);
      resolve(foundPrinters(answers));
    }, waitMs).unref?.();
  });
  // An answer that names an address outside the local network is not a printer of this network.
  return Promise.all([asked, ...more.map((find) => find(waitMs).catch(() => []))]).then((found) => found.flat().filter(local).sort((a, b) => a.name.localeCompare(b.name)));
}
